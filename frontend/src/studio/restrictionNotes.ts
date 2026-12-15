import { factReady } from './plan/member';
import { domeMentions, facilities } from './facility';
import {keepActivity,onlyHistoryOrRelease,withoutRoutineRest} from './exerciseChoicesModel';
import { exerciseAliases } from './exerciseNames';
import { CARDS } from './plan/catalog';
import { ceilingIssue, resistanceCeiling } from './resistanceCeiling';
import type { Exercise, Member } from './plan/types';

type Activity={quotedCeiling?:ReturnType<typeof resistanceCeiling>;deferCeiling?:boolean;sessionRows?:Exercise[];cardId?:string;name:string;kind?:string;equipment?:string;instructions?:string;alternative?:string};
// Normalize before dropping spaces so “조금 물” never becomes “금물”.
export function restrictionText(source:string) {
  return source.replace(/금물/g,'금지').replace(/중\s+지금/g,'중·지금').replace(/\s/g,'');
}
const compact=(s:string)=>domeMentions(restrictionText(s.normalize('NFKC').toLowerCase()));
// Match explicit denials like "불허" in both restriction and duration checks.
// Only normalize the comparison text. Findings must quote the original clause.
const denial=/(?:허용|허가|허락|승인)\s*(?:(?:하|되)지\s*않(?:았)?(?:음|습니다|는다|아요)?|안\s*(?:됨|돼요?|됩니다|된다|함|해요?|합니다|한다))/g;
export function normalizeDenial(text:string) {
  return text.replace(denial,'불허');
}
// A prerequisite or a request is not a completed authorization. Keep explicit
// "필요 없음" distinct and leave completed actions (e.g. 시행 중) alone.
const prerequisite=/(?:아직|현재)?(?:필요(?!(?:가|는)?없|하지않)|기다리|기다림|요청(?!없)|받기전|받을때까지|받아야|나야|확인(?:이?필요|해야)|(?:받은|받고난|난|된)?(?:후|뒤)에?(?:만|[^,，;]*(?:가능|(?:시행|시작|실시)(?!중|함|했|하고))))/;
const unresolvedPermission=/(?:아직|현재|당분간|잠시)?(?:전(?!체|달)|미확인|대기|보류|(?:받|나오?|떨어지|이뤄지|이루어지|되)지(?:는)?(?:않|못)|(?:못|안)(?:받|나|났|떨어|되|됐|됨|돼)|없(?:음|습|이|는|어)|미(?:허가|허락|승인|허용))/;
const pendingResult=new RegExp('(?:'+unresolvedPermission.source+'|'+prerequisite.source+')');
const pendingPermission=new RegExp(/(?:허가|허락|승인|허용)(?:여부)?(?:를|을|이|가|은|는)?(?:모두|둘다|전부)?/.source+pendingResult.source+'|미(?:허가|허락|승인|허용)');
const sharedPending=new RegExp(/(?:모두|둘다|전부)/.source+pendingResult.source);
const prohibition=/금지|중지|중단|보류|불허|불가|하지마|지말|걷지마|걷지않도록|피할것|피하세요|금합니다|금함|금한다|해선안|해서는안|하면안|면안(?:됩|돼|되|됨)|삼가|자제(?:요망|하세요|할것|바람|$)/;
// Requests to pause need clarification. A rest interval during an exercise
// is not a request to omit that exercise.
const holdRequest=/타지않기|생략|제외|빼주|빼세|피해주|피해야|피하기|(?<!발생|악화|증가|지속|동반|재발|호소)하지않(?:기|음|습니다|도록|을것)|할수없|(?<!편|불|분동|초동|시간동|일동|주동|개월동)안(?:됩니다|돼요?|됨|되요|함|하기|하는걸로|하는것으로|할것)|못(?:함|합니다)|쉬기|(?<!내|들이|한숨|숨을)(?:쉬세요|쉬어주|쉬어야|쉬도록|쉬는것으로|쉽니다)/;
function requestsHold(text:string) {
  if (pendingPermission.test(text))return true;
  if (!holdRequest.test(text)) return false;
  const remaining=withoutRoutineRest(text)
    .replace(/(?:허가|허락|허용|승인)(?:이|가)?필요하지않(?:음|습니다)/g,'')
    .replace(/생략(?:하지(?:마세요|말아주세요|않음|않습니다|않기)|할필요(?:가)?없(?:음|습니다))/g,'')
    .replace(/숨(?:을)?(?:깊게|편하게|천천히)?(?:쉽니다|쉬도록|쉬는것으로)/g,'')
    .replace(/숨(?:을)?(?:깊게|편하게|천천히)?쉬(?:세요|어주|어야|기로)/g,'')
    .replace(/(?:사이(?:에|에는)?|중간에|\d+(?:분|초)(?:간|만|씩만?)?|(?<!오)후|뒤|하면|으면|발생시)(?:잠시|즉시)?(?:쉬세요|쉬어주|쉬어야|쉬기로|쉽니다|쉬도록|쉬는것으로)/g,'');
  return holdRequest.test(remaining);
}
const historical=/지난주|지난달|과거|이전에|종전|예전|당시|어제까지/;
const negative=/(?:금지|중단|중지|보류)(?:가|는|를|이)?(?:할필요(?:는|가)?없(?:음|습니다)|(?:사항)?(?:이|은)?없(?:음|습니다)|하지않(?:음|습니다)|되지않(?:음|았습니다|습니다)|아님|아닙니다|해제(?:됨|함|완료|확인|했습니다|되었습니다|됐습니다|(?:되었음|됐음|됨)을확인(?:했습니다|함|했다))?)[!。]*$/;

// A release applies only to its own subject. A trailing release cannot cancel a
// preceding instruction, a pending condition or a date we cannot establish.
function isolatedRelease(text:string) {
  const end=negative.exec(text);
  if(!end) return false;
  // Strip only a current attribution at the beginning, never arbitrary text
  // preceding a negation. Earlier bans and conditional releases still apply.
  const subject=text.slice(0,end.index)
    .replace(/^(?:(?:오늘|금일)?(?:면담|상담|문진)(?:결과|에서)[:：,]?)/,'')
    .replace(/^(?:현재는?|오늘부터)/,'').replace(/(?:은|는|을|를)$/,'');
  if (!subject) return true;
  return subject.split(/및|[,·/]/).every(name=>/^(?:모든운동|운동(?:전면)?|유산소(?:운동)?|근력운동|저항운동|웨이트|보행|산책|사이클|(?:실내|고정식)?자전거)$/.test(name)
    || CARDS.some(card=>compact(card.name)===name || compact(card.name).replace(/^(머신|맨몸|고정식)/,'')===name));
}

// A single recorded release is distinct from a conditional or mixed restriction.
export function healthLimitText({health}:Member) {
  const value=health.value;
  if(!value || !factReady(health)) return value;
  const clauses=restrictionClauses(value);
  return clauses.length===1 && clauses[0].nonBan && isolatedRelease(clauses[0].text) &&
    /금지(?:(?:가|는|를|이)?해제|사항(?:이|은)?없(?:음|습니다))/.test(clauses[0].text) ? '' : value;
}

// A prospective stop instruction is distinct from an order to stop now.
const conditionalStop=/^(?:(?:운동|걷기|보행|산책|(?:고정식|실내)?자전거|유산소운동)(?:중|도중|시))?(?:(?:통증|증상|불편|이상|어지럼)(?:이|을)?(?:있으면|생기면|심해지면|악화될경우|악화되면|악화시|발생시|발현시|시|하면|할때)|어지러우면|어지러울때)(?:그때)?(?:즉시)?(?:(?:해당)?(?:운동|걷기|보행|자전거)(?:을|를)?)?(?:즉시)?(?:중단|중지)(?:하세요|하십시오|합니다|한다)?[!]*$/;

// Keep shared predicates intact ("걷기 / 자전거 금지"). Only split when
// the preceding activity has its own predicate and a new subject follows.
const changeOfSubject=new RegExp(
  '('+denial.source+'|금물|금지|중지|중단|허용|허가|허락|승인|가능|(?:해|어|셔|아)도\\s*되|불허|불가|보류|해제|제외|생략|피해\\s*주세요|쉬세요|안\\s*됩니다)'+
  /\s*(?:하고|하지만|하되|하나|지만|되고|됩니다만|필요\s*없지만|및|[/／])\s*(?=걷기|보행|산책|(?:고정식\s*|실내\s*)?자전거|사이클|근력|유산소|스쿼트)/.source,'g');

// Leave the original quote intact. An isolated negation is not a prohibition.
// A historical instruction alone does not establish what applies today.
export function restrictionClauses(value:string) {
  const fragments:string[]=[];
  for(const sentence of value.split(/[\r\n;。]|\.(?!\d)/)) {
    // A condition at either end can govern every release in the sentence.
    // Do not turn a fragment into an independent clearance.
    const text=compact(sentence);
    // A shared result governs every named activity, including the first one.
    if(sharedPending.test(text) || /(?:모두|둘다|전부)(?:아직|현재|당분간|잠시)?(?:보류|금지|중지|중단|불가|불허|미확인|대기|생략|제외|미승인|미허가)/.test(text)) {
      fragments.push(...sentence.split(/(?<=(?:(?:가능|허용|허가|허락|승인)(?:하나|하지만|하되|지만)|(?:해|어|져|셔|아)도\s*되지만))\s*(?=걷기|보행|산책|자전거|사이클|스쿼트|실내|고정식)/));
      continue;
    }
    const conditions=text.replace(/(?:걷기|보행|(?:고정식|실내)?자전거|사이클|유산소|근력운동)(?:은|는)?(?:보류|(?:최대)?\d+(?:\.\d+)?분(?:이내|이하|미만|까지)?)/g,'');
    if (/해제|금지(?:가|는)?아님/.test(text) &&
        (historical.test(text) || /재검|검사|진료|후|일자|내일|다음|부터|까지|경우|조건|따라|면|미확인|확인필요|여부|예정|보류|아님$|해제전|승인전|미정|아직|불명|모름|[?0-9]/.test(conditions))) {
      fragments.push(sentence);
      continue;
    }
    let part='';
    for(const fragment of sentence.replace(changeOfSubject,'$1\n').split(/[,，\n]/)) {
      if(resistanceCeiling(part) || prohibition.test(compact(part)) || requestsHold(compact(part)) || /허용|허가|허락|승인|가능|해제|(?:해|어|셔|아)도\s*되$/.test(part)) {fragments.push(part);part='';}
      part+=(part?',':'')+fragment;
    }
    fragments.push(part);
  }
  return fragments.map(raw=>raw.trim()).filter(Boolean).map(source=>{
    // Preserve the word boundary in “보행이 미허가” versus “이미 허가”.
    const text=normalizeDenial(compact(source.replace(/이미\s*(?=허가|승인|허용|허락)/g,'벌써')));
    const nonBan=keepActivity(text) || onlyHistoryOrRelease(text) || isolatedRelease(text) || conditionalStop.test(text) ||
      (/중단|중지/.test(text) && CARDS.some(card=>{
        const name=compact(card.name);
        return text.startsWith(name) && conditionalStop.test(text.slice(name.length).replace(/^(중|시|후)/,''));
      }));
    return {source,text,nonBan,past:historical.test(text)};
  });
}

export const walkingCue=(text:string)=>/걷기|걷지|걷고|걷다|걷는|걷도록|걷습니다|걷는다|걷겠습니다|걷기로|걸으|걸어|걸을|걸음|보행|산책/.test(text);

const aliases=CARDS.flatMap(c=>[...new Set([compact(c.name).replace(/^(머신|맨몸|고정식)/,''),...exerciseAliases(c)])]
    .map(name=>({id:c.id,kind:c.kind,name})));

function applies(subject:string,activity:Activity) {
  const card=CARDS.find(c=>c.id===activity.cardId);
  const names=[activity.name,card?.name].filter((name):name is string=>!!name).map(compact);
  const kind=activity.kind??card?.kind;
  const mentioned=aliases.filter(c=>c.name && names.some(n=>n.includes(c.name)));
  const resistance=kind==='resistance'||mentioned.some(c=>c.kind==='resistance');
  const isWalk=activity.cardId==='walk'||names.some(n=>walkingCue(n));
  if(/모든운동|일체의운동|운동(?:은|을|이)?(?:일체|전면|자체|모두)|전체운동|전종목/.test(subject)) return true;
  if(walkingCue(subject) && isWalk) return true;
  if(/유산소/.test(subject) && (kind==='aerobic'||isWalk)) return true;
  if(/근력운동|저항운동|웨이트/.test(subject) && resistance) return true;
  if(/자전거|사이클/.test(subject) && (activity.cardId==='cycle'||names.some(n=>/자전거|사이클/.test(n)))) return true;
  // A restriction can name the tool instead of the movement, including
  // a shared prohibition such as “걷기 및 BOSU 금지”.
  const dome=facilities.dome;
  if (dome.match.test(subject) && (activity.cardId===dome.id ||
      names.some(n=>dome.match.test(n)) || dome.match.test(compact(activity.equipment??'')))) return true;
  // The chair variant is also recorded as 의자 스쿼트. A generic squat
  // restriction cannot be bypassed by the alternative display name.
  const generic=/(?<!맨몸|고블릿|의자|메디슨볼)스쿼트/;
  const generalSquat=generic.test(subject);
  if(subject.includes('스쿼트') && names.some(n=>generic.test(n)))return true;
  if(generalSquat &&
      (activity.cardId==='chair-squat' || names.some(n=>n.includes('의자앉았다일어나기'))))return true;
  const matches=aliases.filter(c=>c.name && (c.name==='스쿼트'?generalSquat:subject.includes(c.name)));
  if(matches.some(c=>c.id===activity.cardId || names.some(n=>n.includes(c.name)))) return true;
  if (names.some(name=>name && subject.includes(name))) return true;
  if(!kind && !mentioned.length && /근력운동|저항운동|웨이트|유산소/.test(subject)) return undefined;
  if(/^(?:bosu(?:probalancetrainer|pro)?|보수볼|보수돔|균형돔|밸런스돔|반구형균형기구)(?:의|은|는|을|를)?(?:사용|이용)?(?:금지|보류|불허|불가|중지|중단)[!]*$/.test(subject)) return false;
  if(matches.length || walkingCue(subject) || /자전거|사이클|유산소|근력운동|저항운동|웨이트/.test(subject)) return false;
  if([activity.equipment,card?.equipment].some(n=>n && subject.includes(compact(n)))) return true;
  // Unknown targets need confirmation rather than a guessed match.
  return undefined;
}

export function rehabNoteFields(member:Member) {
  const r=member.rehab;
  if(!r) return [];
  return [
    ['재활 제한',r.restrictions,r.source],
    ['재활 기능·동반 처치',r.functionalStatus,r.source],
    ['재활 진행 조건',r.progression,r.source],
  ] as const;
}

export function restrictionIssue(member:Member,activity:Activity,preference='',question='',reason=''):{status:'unknown'|'conflict';detail:string;memberField:string}|null {
  const fields=[
    ['선호·여건',preference,'상담 입력'],['상담 질문',question,'상담 입력'],['방문 이유',reason,'상담 입력'],
    ...rehabNoteFields(member),
    ['건강 확인',member.health.value,member.health.source],['운동 제한',member.restrictions.value,member.restrictions.source],
    ['기본 정보·환경',member.information.value,member.information.source],
    ['현재 활동',member.activity,member.information.source],['운동 경험',member.experience,member.information.source],
  ] as const;
  const fieldKey=({'선호·여건':'preference','상담 질문':'question','방문 이유':'reason','재활 제한':'rehab','재활 기능·동반 처치':'rehab','재활 진행 조건':'rehab','건강 확인':'health','운동 제한':'restrictions','기본 정보·환경':'information','현재 활동':'activity','운동 경험':'experience'});
  for (const [label,value,source] of fields) {
    for(const {text,source:quote,nonBan,past} of restrictionClauses(value)) {
      // General notes have a separate, date-bound choice confirmation flow.
      const generalNote=label==='기본 정보·환경' || label==='현재 활동' || label==='운동 경험';
      const ceiling=resistanceCeiling(quote);
      if(ceiling) {
        if(activity.deferCeiling)continue;
        const issue=ceilingIssue(ceiling,activity);
        if(issue)return {...issue,memberField:fieldKey[label],detail:label+' “'+quote+'” ('+(source||'출처 미확인')+') · '+activity.name+' '+issue.detail};
        continue;
      }
      const hold=generalNote ? pendingPermission.test(text) : requestsHold(text);
      if(nonBan || (!prohibition.test(text) && !hold)) continue;
      // Numeric ceilings, not bans on the whole exercise, are checked against session totals.
      const timed=text.match(/^(?:현재|오늘|실내|준비운동후|담당자지시:?)?(?:걷기|유산소|사이클|(?:실내|고정식)?자전거|보행|산책)(?:은|는|을|를|운동|시간|타기|회차당|회당|한회차에|한번에|:|총|합계|1회당)*(.*)$/)?.[1];
      if(!hold && timed && (/^(?:최대|상한:?)?\d+(?:\.\d+)?(?:분(?:\d+초)?|초)(?:은|는)?(?:초과|이상)(?:은|는)?(?:금지|불가|불허)(?:입니다|입니다만|으로|로|제한합니다|합니다)?$/.test(timed) ||
          /^(?:연장|증량|추가|단축|변경|늘리기)금지$/.test(timed))) continue;

      // A walking symptom in the preamble does not narrow a general exercise ban.
      const general=/(?<!근력|저항|유산소|걷기|걷는|보행|산책|자전거|사이클|스쿼트|웨이트)운동(?:을|은|이)?(?:당분간|오늘|이번주|일단)?/g;
      const blanket=[...text.matchAll(general)].some(m=>{
        const after=text.slice(m.index!+m[0].length);
        return /^(?:금지|금합|금함|금한|중단|중지|보류|불가|하지|해선|해서는|하면안|불허|삼가|자제)/.test(after)
          || (hold && (holdRequest.exec(after)?.index===0 || pendingPermission.exec(after)?.index===0));
      });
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
      // The R1 whitelist is already checked by order id and exact dose.
      if(label.startsWith('재활 ') && /^(?:확인된|확인한|허용된|허용한)?(?:목록|허용표|지시|동작|운동)(?:밖|외)(?:의)?(?:동작|운동)?금지$/.test(text))continue;
      if(match===undefined && !blanket && !/금|불허|지말|하지마|걷지마|운동|해선안|해서는안|하면안|면안됩/.test(text))continue;
      const unclear=hold || past || /해제|아님|여부|예정|미확인|[?]/.test(text) || (match===undefined && !blanket);
      const limit=member.restrictions.status==='not_applicable'
        ? ' · 운동 제한 없음 확인 ('+(member.restrictions.source||'출처 미확인')+')':'';
      return {memberField:fieldKey[label],
        status:unclear?'unknown':'conflict',detail:label+' “'+quote+'” ('+(source||'출처 미확인')+')'+limit+
        ' · '+location+(unclear?'에 적용되는 시점과 범위를 확인하고 원문을 정정하거나 운동을 보류하세요.':'의 금지 기록과 충돌합니다. 해당 운동을 제외하거나 출처와 대조해 정정하세요.')};
    }
  }
  return null;
}
