import { CARDS, type Member } from './model';

type Activity={cardId?:string;name:string;kind?:string;equipment?:string;instructions?:string;alternative?:string};
const compact=(s:string)=>s.normalize('NFKC').toLowerCase().replace(/\s/g,'');
const prohibition=/금지|중지|중단|불허|불가|하지마|지말|걷지마|피할것|피하세요|금합니다|금함|금한다|해선안|해서는안|하면안|면안됩/;
const historical=/지난주|지난달|과거|이전에|종전|예전|당시|어제까지/;
const negative=/(?:금지|중단|중지)(?:가|는|를|이)?(?:사항없음|하지않음|하지않습니다|아님|아닙니다|해제(?:됨|함|했습니다)?|없음|없습니다)[!。]*$/;

// Leave the original quote intact. An isolated negation is not a prohibition.
// A historical instruction alone does not establish what applies today.
export function restrictionClauses(value:string) {
  const fragments:string[]=[];
  for(const sentence of value.split(/[\r\n;。]|\.(?!\d)/)) {
    let part='';
    for(const fragment of sentence.split(/[,，]/)) {
      if(prohibition.test(compact(part)) || /허용|가능|해제/.test(part)) {fragments.push(part);part='';}
      part+=(part?',':'')+fragment;
    }
    fragments.push(part);
  }
  return fragments.map(raw=>raw.trim()).filter(Boolean).map(source=>{
    const text=compact(source);
    const nonBan=negative.test(text) && (text.match(/금지|중단|중지|불허|불가|지말/g)?.length===1)
      && !/\d|최대|상한|이내|까지|초과|이상|[?？]|예정|미확인/.test(text);
    return {source,text,nonBan,past:historical.test(text)};
  });
}

export const walkingCue=(text:string)=>/걷기|걷지|걷고|걷다|걷는|걷도록|걷겠습니다|걸으|걸어|걸을|걸음|보행|산책/.test(text);

function applies(subject:string,activity:Activity) {
  const card=CARDS.find(c=>c.id===activity.cardId);
  const names=[activity.name,card?.name].filter((name):name is string=>!!name).map(compact);
  const kind=activity.kind??card?.kind;
  const aliases=CARDS.map(c=>({id:c.id,kind:c.kind,name:compact(c.name).replace(/^(머신|맨몸|고정식)/,'')}));
  const mentioned=aliases.filter(c=>c.name && names.some(n=>n.includes(c.name)));
  const resistance=kind==='resistance'||mentioned.some(c=>c.kind==='resistance');
  const isWalk=activity.cardId==='walk'||names.some(n=>walkingCue(n));
  if(/모든운동|일체의운동|운동(?:은|을|이)?(?:일체|전면|자체|모두)|전체운동|전종목/.test(subject)) return true;
  if(/걷기|보행|걷지/.test(subject) && isWalk) return true;
  if(/유산소/.test(subject) && (kind==='aerobic'||isWalk)) return true;
  if(/근력운동|저항운동|웨이트/.test(subject) && resistance) return true;
  if(/자전거|사이클/.test(subject) && (activity.cardId==='cycle'||names.some(n=>/자전거|사이클/.test(n)))) return true;
  const matches=aliases.filter(c=>c.name && subject.includes(c.name));
  if(matches.some(c=>c.id===activity.cardId || names.some(n=>n.includes(c.name)))) return true;
  if (names.some(name=>name && subject.includes(name))) return true;
  if(!kind && !mentioned.length && /근력운동|저항운동|웨이트|유산소/.test(subject)) return undefined;
  if(matches.length || /걷기|걷지|보행|자전거|사이클|유산소|근력운동|저항운동|웨이트/.test(subject)) return false;
  if([activity.equipment,card?.equipment].some(n=>n && subject.includes(compact(n)))) return true;
  // Unknown targets need confirmation rather than a guessed match.
  return undefined;
}

export function restrictionIssue(member:Member,activity:Activity,preference=''):{status:'unknown'|'conflict';detail:string;memberField:string}|null {
  const fields=[
    ['선호·여건',preference,'상담 입력'],
    ['건강 확인',member.health.value,member.health.source],['운동 제한',member.restrictions.value,member.restrictions.source],
    ['기본 정보·환경',member.information.value,member.information.source],
    ['현재 활동',member.activity,member.information.source],['운동 경험',member.experience,member.information.source],
  ] as const;
  for (const [label,value,source] of fields) {
    for(const {text,source:quote,nonBan,past} of restrictionClauses(value)) {
      if(nonBan || !prohibition.test(text)) continue;
      // Numeric ceilings, not bans on the whole exercise, are checked against session totals.
      if(/걷기|유산소|사이클|자전거|보행/.test(text) &&
        /(?:분|초)(?:은|는)?(?:초과|이상)|(?:연장|증량|추가|단축|변경|늘리기)금지/.test(text) &&
        (text.match(/금지|중단|중지|불허|불가|지말/g)?.length??0)===1) continue;

      const blanket=/(?:^|오늘부터|당분간|지시로|현재|오늘은)운동(?:을|은)?(?:금|중단|중지|불가|하지|해|하면|불허)/.test(text);
      let match=applies(text,activity);
      let location=activity.name;
      if (!blanket && match!==true) {
        for (const [field,body] of [['시작 방법',activity.instructions],['대안',activity.alternative]] as const) {
          const phrase=restrictionClauses(body??'').find(part=>{
            if (!applies(text,{name:part.source})) return false;
            const omitted=part.text.match(/^([가-힣a-z]+?)(?:은|는|을|를)?(?:하지마세요|하지않습니다|하지말것|금지|하지마십시오)[!]*$/);
            return !omitted || !CARDS.some(c=>[compact(c.name),compact(c.name).replace(/^(머신|맨몸|고정식)/,'')].includes(omitted[1]));
          });
          if (phrase) {match=true;location+=' · '+field+' “'+phrase.source+'”';break;}
        }
      }
      if(!blanket && match===false)continue;
      if(match===undefined && !blanket && !/금|불허|지말|하지마|걷지마|운동|해선안|해서는안|하면안|면안됩/.test(text))continue;
      if(/(?:통증|증상|불편|이상|어지럼)(?:이|을)?(?:있으면|생기면|심해지면|발생시|발현시|시|하면|할때)(?:즉시|운동을?|해당운동을?)*(?:중단|중지)(?:하세요|합니다|한다)?$/.test(text) && !/금지|불허|지말|모든운동/.test(text))continue;
      const unclear=past || /해제|아님|여부|예정|[?]/.test(text) || (match===undefined && !blanket);
      const limit=member.restrictions.status==='not_applicable'
        ? ' · 운동 제한 없음 확인 ('+(member.restrictions.source||'출처 미확인')+')':'';
      return {memberField:({'선호·여건':'preference','건강 확인':'health','운동 제한':'restrictions','기본 정보·환경':'information','현재 활동':'activity','운동 경험':'experience'})[label],
        status:unclear?'unknown':'conflict',detail:label+' “'+quote+'” ('+(source||'출처 미확인')+')'+limit+
        ' · '+location+(unclear?'에 적용되는 시점과 범위를 확인하고 원문을 정정하거나 운동을 보류하세요.':'의 금지 기록과 충돌합니다. 해당 운동을 제외하거나 출처와 대조해 정정하세요.')};
    }
  }
  return null;
}
