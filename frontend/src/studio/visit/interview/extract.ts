import { interviewCaution, privateInterview } from '../transcript';
import { privateAttribution } from '../interviewPrivacy';
import type { Candidate, Field, Turn } from './types';

const uncertain = /아니|아닌|정정|취소|없|않|못 |말고|싫|안\s*(?:돼|되|할|해)|불가|과거|지난|예전|작년|어제|했었|기억|아마|아직|미정|둘 중|또는|거나|대신|모르|몰라/;
const past = /과거|작년|예전|그때|지난|전에|당시/;
const restriction = /허용|허가|금지|중단|보류|불가|말라|말랬|쉬라|하지마|하지말|쉬어|제한|수술|병원|의사|피하|금물|재활|통원|담당자|못하게|안된|불허|쓰러|실신/;
const discomfort = /불편|아팠|아파|아프|통증|부상|다쳤|다쳐|다친|다치|부러|골절/;
const holdPattern = /운동.{0,10}(?:보류|안할|안하|않|원치|싫|나중|다음에|말고|그만(?:할|하겠|하고싶))|오늘(?:은)?그만할|실천.{0,8}(?:보류|않|원치|안할)|설명만|결과만/;
const privatePhrase = /닉네임|별명|별칭|비공유|(?:기록|공유|공개|전달|저장|안내문|남기).{0,8}(?:안했|안해|안하|안돼|안되|않|빼|제외|싫|말아|말고|금지|원치|하지마)|공유하지|남기지|기록하지|보여주지|적지말|말하지|비밀|보내지|공개하지|전달하지/;
export function signals(text:string) {
  const clean=text.normalize('NFKC').replace(/\s/g,'');
  const hold=holdPattern.test(clean);
  // Normalize whole words first. A preceding syllable can belong to the
  // restricted movement itself (요가 금함, 런지 금함).
  // Joining the weekday and fee ("평일 회비") looks like "일회".
  // Normalize that boundary only for a complete, standalone inquiry.
  const forCaution=(facilityQuestion(text)?text.replace('회비','이용료'):text).normalize('NFKC')
    .replace(/(?:궁금|(?:^|\s)(?:지금|조금|요금|방금))(?=\s*[함하한합])/g,'').replace(/\s/g,'');
  const restricted=restriction.test(clean) || /금(?:함|하|한|합)/.test(forCaution);
  const address=/\d(?:동|호|번지)|아파트\d{1,4}[-–]\d/.test(clean);
  const privateNote=/(?:^|\s)(?:제|우리)\s*(?:형|조카|동생|언니|오빠|누나|아들|딸)(?:은|는|가|이|의|도|\s|[.,]|$)/.test(text) || privateInterview(text) || privateAttribution.test(clean) || privatePhrase.test(clean) ||
    /님|씨(?:는|가|의|에게|께|도|[.,]|$)|라고(?:해요|합니다)|회원|고객|성함|번호|관리용|아이디|코드|차트|연락|전화|카톡|계좌|비번|\d{5}|[a-z]{1,8}[-_]?\d{3,}/i.test(clean);

  const caution=!!interviewCaution(forCaution);
  const voluntary=/^(?:오늘은?)?(?:운동|실천)(?:은|을)?(?:보류|원치않|하지않|정하지않|안할)(?:할게요|할래요|을래요|습니다|겠어요|요)?[.!]?$/.test(clean);
  // Match the location before removing spaces. "아파 트레이닝을" still reports pain.
  const symptoms=text.normalize('NFKC').replace(/(?:^|[\s,])아파트(?=에서|에|의|내|단지|[.,\s]|$)/g,' ').replace(/\s/g,'');
  const safety=!voluntary && (restricted || discomfort.test(symptoms) ||
    (caution && !/정정|아니라|수정|설명만|결과만/.test(clean)) ||
    !!interviewCaution(forCaution.replace(/정정|아니라|수정|설명만|결과만/g,'')));
  return {privateNote:privateNote || address,hold,safety, caution, pastOnly:safety && !restricted && past.test(clean) &&
    discomfort.test(symptoms) && !/지금|요즘|현재|아직|오늘|계속/.test(clean)};
}

// Offer an editable wording only for a single, explicit facility inquiry.
export function facilityQuestion(raw:string) {
  const match=/^(?:오늘은?\s*)?(?:(평일|주말|공휴일|토요일|일요일)\s*)?(요금|회비|이용료|운영 시간|이용 시간)(?:이|만|은|는|가)?\s*(?:궁금해요|궁금합니다|문의|알고 싶어요)[.?!？]?$/.exec(raw.trim());
  if(!match)return;
  const subject=[match[1],match[2]].filter(Boolean).join(' ');
  return subject+(/시간|금$/.test(subject)?'은':'는')+' 어디서 확인하나요?';
}

export function minutesValue(text:string):number|undefined {
  const match=/^([1-9]\d{0,2})\s*분$/.exec(text);
  if(match && Number(match[1])<=240) return Number(match[1]);
}

// Bind every suggestion to an unambiguous slice of the original answer.
export function excerpt(turn:Turn, field:Field, quote:string, source:Candidate['source']):Candidate|undefined {
  const start=turn.text.indexOf(quote);
  if(!quote.trim() || quote.length>140 || start<0 || start!==turn.text.lastIndexOf(quote)) return;
  return {turnId:turn.id,field,quote,start,end:start+quote.length,source,state:'proposed'};
}

const timePattern=/(?:평일|주말)\s*(?:출근|퇴근)\s*(?:직후|이후|전|후)|(?:[월화수목금토일]요일|평일|주말|점심|퇴근|출근)(?:\s*(?:오전|오후|아침|저녁|식후|직후|이후|전|후))?|오전|오후|아침|저녁/;
const placePattern=/(?:^|[\s,])((?:회사\s*)?(?:집|헬스장|공원|체육관|복도|거실|실내|야외|사무실|학교|산책로))(?=에서|으로|이요|입니다|[.,\s]|$)/;
const noTime=/주당|주간|일주일|한\s*주|합계|누적|총합|하루|대략|예상|아닙|아녜|잘못|당시|그때|가량|내외|싶|걸었|했어요|걸려|걸리|희망|하고\s*싶|걸을|운동량|걷기로|합의|권장|쉬는|걸려|걸림|상한|이상|이하|이내|까지|최소|최대|정도|약\s*\d|[~∼～–—-]|\d[.,]\d|시간\s*\d|분의|분씩|분간|[?？]/;

// Only the complete availability clause may override an unrelated goal
// ("운동하고 싶어요. 집에서 20분 가능해요."). Keep approximations out of the draft.
const beginner=/(?:^|가능하고\s+)(운동[은이]?\s*처음(?:이에요|입니다|이요)?)$/;
const windowPattern=new RegExp([
  String.raw`^(?:(?:평일|주말|[월화수목금토일]요일)(?:에는|에|은|는)?\s*)?`,
  String.raw`(?:(?:퇴근\s*후|출근\s*전|오전|오후|아침|저녁|점심)(?:에는|에|은|는)?\s*)?`,
  String.raw`(?:(?:집|공원|회사\s*복도|거실|헬스장|체육관|사무실|학교|산책로)에서(?:는)?\s*)?`,
  String.raw`(약\s*)?(\d+\s*분)\s*(정도|가량)?\s*(?:가능(?:해요|합니다|해)?|여유가\s*있(?:어요|습니다))$`,
].join(''));
const preference=/^(?:걷기|산책|근력 운동|실외 운동|실내 운동|요가|수영|자전거)(?:을|를)?\s*(?:선호해요|선호합니다|좋아해요)$/;
const goal=/^(?:(?:운동|걷기|산책)(?:을|를)?\s*(?:시작하고|하고|배우고)|몸을\s*(?:좀\s*)?움직이고|(?:아침|점심|저녁|오전|오후)\s*시간을\s*활용하고)\s*싶어요$/;

// Splitting off a qualifier can change the person, time period or meaning.
// Extract a second fact only if every sentence has a recognized role.
function explicitContext(text:string,asked?:Turn['asked']){
  if(/[?？]|\d[.,]\d/.test(text))return;
  const facts:{experience?:string;preference?:string;minutes?:string;approximate?:boolean}={};
  for(const line of text.split(/[.。!]/).map(p=>p.trim()).filter(Boolean)){
    if(goal.test(line))continue;
    if(asked==='support' && /^(?:기구\s*)?(?:사용법|자세|조작법|사용 방법)(?:이|가)?\s*궁금(?:해요|합니다)$/.test(line))continue;
    if(preference.test(line)){
      if(facts.preference)return;
      facts.preference=line;
      continue;
    }
    const novice=line.match(beginner);
    if(novice){
      if(facts.experience)return;
      facts.experience=novice[1];
      if(line===novice[1])continue;
    }
    const match=line.replace(beginner,'가능').match(windowPattern);
    if(!match || !minutesValue(match[2]) || facts.minutes)return;
    facts.minutes=match[2];
    facts.approximate=!!(match[1] || match[3]);
  }
  return facts;
}

export function suggestedMinutes(turn?:Turn) {
  if(!turn || turn.correction || turn.containsAlias || uncertain.test(turn.text))return;
  const flag=signals(turn.text);
  if(flag.privateNote || flag.safety || flag.hold || flag.caution)return;
  if(turn.asked==='minutes'){
    const short=/^(?:약\s*)?(\d+\s*분)\s*(?:정도|가량)(?:요|예요|입니다)?[.!]?$/.exec(turn.text);
    if(short && minutesValue(short[1]))return short[1];
  }
  const facts=explicitContext(turn.text,turn.asked);
  if(facts?.approximate)return facts.minutes;
}

export function extract(turn:Turn):Candidate[] {
  const {text,asked,correction}=turn;
  const list:Candidate[]=[];
  const add=(field:Field,value?:string)=>{
    if(!value || (correction && correction.field!=='whole' && field!==correction.field))return;
    const item=excerpt(turn,field,value,'rule');
    if(item) list.push(item);
  };
  const flag=signals(text);
  if(flag.privateNote || flag.safety || flag.hold || /^(?:잘\s*)?(?:모르|몰라|미정|미확인|기억이?\s*안)/.test(text))return [];
  if(correction && correction.field!=='whole' && correction.field!=='minutes' && !flag.caution){
    add(correction.field,text);
    return list;
  }
  if((asked==='purpose' || asked==='priority' || turn.kind==='opening') && !/[?？].+[?？]/s.test(text))add('request',text);
  const facts=correction?undefined:explicitContext(text,asked);
  const specific=facts?.experience || facts?.preference || facts?.minutes;
  if(!specific && (asked==='experience' || asked==='activity' || asked==='preference' || asked==='equipment')){
    if(!flag.caution) add(asked,text);
  }
  if((!specific && asked==='barrier') || /야근|교대근무|막막/.test(text)){
    const ambiguous=uncertain.test(text) || /불확실|미확인|모름|아닙|아녜|안\s*해|안\s*하|안\s*했/.test(text);
    if(!ambiguous)add('barrier',text.match(/야근|교대근무|막막/)?.[0] ?? text);
    else if(asked==='barrier')add('barrier',text);
  }
  if(uncertain.test(text) || flag.caution)return list;
  // Keep the entire statement as an interview excerpt, never as verified equipment.
  if(asked==='place' && !correction){
    const tool=/^(?:집|거실|사무실|체육관|헬스장)에서\s*가능(?:해요|합니다)[.!。]\s*((?:튼튼한\s*)?(?:의자|밴드|매트|아령|덤벨)(?:가|이)?\s*(?:하나|한\s*개)?\s*있(?:어요|습니다))[.!。]?$/.exec(text);
    add('equipment',tool?.[1]);
  }
  // A compact reply to a setting question can contain both fields.
  // Match the entire answer. A duration in an intention or a past action
  // is not an available time.
  if((asked==='place' || asked==='minutes') && !correction){
    const pair=/^(집|회사 복도|공원|헬스장|체육관|사무실|거실|산책로)(?:에서)?[ ,，/]+(\d+\s*분)[.!]?$/.exec(text);
    if(pair && minutesValue(pair[2])){
      add('place',pair[1]);add('minutes',pair[2]);
      return list;
    }
  }
  add('experience',facts?.experience);
  add('preference',facts?.preference);
  const directed=correction?.field==='minutes' || asked==='minutes';
  const durations=text.match(/\d+\s*분/g);
  const available=/(?:가능|여유|시간이?\s*나|비어|남아요)/.test(text);
  if(facts?.minutes && !facts.approximate)add('minutes',facts.minutes);
  else if(durations?.length===1 && !noTime.test(text) && minutesValue(durations[0]) &&
      (/\d+\s*분\s*(?:가능|여유|남아|비어)|(?:가능한\s*시간|여유\s*시간)\s*[:：]?\s*\d+\s*분/.test(text) ||
       (directed && /^\d+\s*분(?:이에요|입니다|이요|요)?[.!]?$/.test(text))))
    add('minutes',durations[0]);
  const clauses=text.split(/[.。!?]/).filter(part=>/가능|여유|시간이?\s*나|비어|남아요/.test(part));
  const setting=available ? (clauses.length===1 ? clauses[0] : '') : text;
  if((available || asked==='place' || asked==='availability' || correction) &&
      !/싶|했어요|걸었/.test(setting)){
    add('place',setting.match(placePattern)?.[1]);
    add('availability',setting.match(timePattern)?.[0]);
  }
  if(!specific && asked==='place' && !list.some(c=>c.field==='place') && !/\d/.test(text))add('place',text);
  if(!specific && asked==='availability' && !list.some(c=>c.field==='availability'))add('availability',text);
  return list;
}

// The model can suggest new excerpts, never trim away context or supply a dose.
export function allowedQuote(turn:Turn, field:Field, quote:string) {
  const flag=signals(turn.text);
  if(flag.caution || flag.hold || flag.safety || flag.privateNote || turn.correction ||
      uncertain.test(turn.text) || /모름|몰랐|불확실|확실하지|미확인/.test(turn.text.replace(/\s/g,'')) ||
      !excerpt(turn,field,quote,'model')) return false;
  if(field==='minutes' || field==='place' || field==='availability')
    return extract(turn).some(c=>c.field===field && c.quote===quote);
  const cues:Partial<Record<Field,RegExp>>={
    barrier:/야근|교대|시간.*부족|바빠|막막|부담/,
    activity:/걷|걸어|산책|러닝|운동|헬스|요가|수영|자전거|조깅|달리/,
    experience:/경험|배웠|해\s*봤|다녔|해본/,
    preference:/좋아|선호|편해|원해|해보고/,
    equipment:/의자|밴드|아령|덤벨|매트|기구|맨몸/,
  };
  if(!cues[field]?.test(quote))return false;
  if(field==='equipment'){
    const source=turn.text.normalize('NFKC').replace(/\s/g,'');
    const items=source.match(new RegExp(cues.equipment!, 'g'));
    if(items?.length!==1 || source.includes('?') ||
        !new RegExp(items[0]+'(?:은|는|이|가|도|을|를)?(?:집에)?(?:(?:가지고|갖고)?(?:있어요|있습니다|있어)|보유중(?:이에요|입니다)?|사용가능(?:해요|합니다)?)(?:[.!。]|$)').test(source))return false;
  }
  if(/(?:^|\s)안\s*\S|전에|그만뒀|그만두|포기했|안나가|안다녀|안가요|안해|안하|안걸|안뛰/.test(turn.text))return false;
  if((field==='activity' || field==='experience') &&
      /려고|계획|예정|목표|할게|할생각|내일|앞으로|할거|할래|하겠|희망|할까|싶|시작하|해볼|봤으면|웠으면|좋겠|배우면|했으면|하면좋|해보면|다면/.test(turn.text.replace(/\s/g,'')))return false;
  if(field==='activity' && (/시작하|려고|싶|계획|예정|해\s*볼|희망|선호|좋아|할까|했어요|다녔|했었/.test(quote) ||
      !/평소|요즘|출퇴근|매일|하고\s*있|다녀|다니|걸어요|합니다|해요/.test(quote)))return false;
  if(/\d/.test(turn.text) && quote!==turn.text)return false;
  return !/[<>@]|승인|합의|확정|처방/.test(quote);
}
