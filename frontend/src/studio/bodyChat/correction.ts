import rules from '../../../../data/consultation-history.json' with {type:'json'};
import { minutesValue, signals } from '../visit/interview/extract';
import { aboutSomeoneElse } from './history';
import { fields, type Field, type Interview } from './interview';

export type Correction =
  | {kind:'replace'; field:Field; value:string}
  | {kind:'ask'; field:Field}
  | {kind:'unclear'};

// Field names and complete answers are separate. A label never authorizes
// extracting a fragment of a longer, uncertain or negative answer.
const names:Record<Field,RegExp>={
  place:/^(?:운동\s*)?장소/,
  minutes:/^(?:한\s*번에\s*)?(?:운동\s*)?(?:가능\s*)?시간(?!\s*(?:대|이?\s*부족))/,
  availability:/^(?:(?:운동\s*)?(?:가능한?\s*)?시간대|가능한\s*때)/,
  goal:/^(?:운동\s*)?목표/,
  activity:/^(?:(?:평소|현재)\s*)?활동/,
  experience:/^(?:운동\s*)?경험/,
  barrier:/^(?:이어가기\s*어려운\s*이유|중단\s*이유|이유)/,
  support:/^도움이\s*필요한\s*부분/,
};
const values:Record<Field,RegExp>={
  place:/^(?:집|공원|야외|헬스장|거실|실내|운동시설|체육관|산책로|사무실|회사복도)$/,
  minutes:/^[1-9]\d{0,2}분$/,
  availability:/^(?:퇴근후|아침|점심(?:식후)?|저녁|주말(?:오전|오후)?|오전|오후|평일)$/,
  goal:/^(?:(?:체력|근력|지구력|유연성)(?:키우기|향상|강화)?|(?:체중|체지방)(?:관리|감량)|건강관리|근비대)$/,
  activity:new RegExp('^(?:생활속걷기|규칙적인운동|거의하지않아요|(?:요즘은?|평소에?|매일|주말마다)?'+rules.sport+'(?:'+rules.current+'|안해요)?)$'),
  experience:new RegExp('^(?:운동처음|운동경험이없어요|평지보행가능|맨몸운동경험|'+rules.sport+rules.past+')$'),
  barrier:/^(?:(?:잦은)?(?:야근|교대근무)(?:때문|때문에|이잦아요)?|시간이?부족(?:해요|했어요)?|(?:기구사용|운동기구|운동)[이가]?(?:막막해요|막막했어요|낯설어요)|혼자하니재미가없어요)$/,
  support:/^(?:기구사용법|운동선택|자세익히기|운동자세|운동순서)$/,
};
const compact=(s:string)=>s.replace(/\s/g,'').replace(/[.!。]+$/,'');
const plain=(s:string)=>compact(s).replace(/(?:이에요|예요|입니다|이요|가능해요|요)$/,'');
function identify(text:string){
  return fields.find(key=>values[key].test(compact(text)) || values[key].test(plain(text)));
}
function equivalent(field:Field,source:string,old:string){
  const normalize=(s:string)=>{
    const q=plain(s);
    if(field==='barrier')return q.replace(/^잦은/,'').replace(/때문에?$/,'');
    if(field==='goal')return q.replace(/(?:키우기|향상|강화)$/,'');
    return q;
  };
  return normalize(source)===normalize(old);
}

const request=/(?:으)?로\s*(?:바꿔\s*(?:줘요?|주세요|줄래요)?|바꿀게요|바꿀래요|(?:수정|정정|변경)(?:해\s*(?:줘요?|주세요)?|할게요))$/;
const again=/^(?:다시\s*(?:답할게요|알려드릴게요|말할게요)|(?:수정|정정|변경)(?:할게요|하고\s*싶어요|해\s*(?:줘요?|주세요))|바꾸고\s*싶어요|바꿔\s*(?:줘요?|주세요)|바꿀게요|잘못\s*(?:말했어요|답했어요|입력했어요))$/;

// Compare against the proposal currently on screen first. Never use a stale
// reference to replace a more recent proposal or a different confirmed field.
export function correctionFor(s:Interview,text:string):Correction|undefined {
  if(text.length>160)return;
  const line=text.trim().replace(/[.!。?？]+$/,'').trim()
    .replace(/^(?:아까|방금|앞에서)(?:\s*말한|\s*말했던)?\s*/,'');
  const label=fields.find(key=>names[key].test(line));
  const rest=label ? line.replace(names[label],'').replace(/^\s*(?:은|는|을|를|만)?\s*/,'') : line;
  const againOnly=!!label && again.test(rest);
  const change=rest.match(/^(.+?)\s*(?:아니라|아니고|말고)\s*(.*)$/);
  const replacement=(change?.[2] ?? rest).trim();
  if(!change && !againOnly && !request.test(replacement))return;
  const value=replacement.replace(request,'').trim();
  // A final 가 can be part of the word (요가). Compare the literal
  // before attempting a reading with a subject particle removed.
  const old=change?.[1]?.trim();
  const previous=old ? [old,old.replace(/[이가]$/,'')] : undefined;
  const match=(source:string)=>fields.find(key=>{
    const known=s.pending?.[key] ?? s.answers[key];
    return known && equivalent(key,known,source);
  });
  const known=previous && previous.map(match).find(Boolean);
  const target=label || known || (previous ? previous.map(identify).find(Boolean) : identify(value));
  if(!target)return;
  if(aboutSomeoneElse(text) || signals(text).privateNote || /[?？]/.test(text))return {kind:'unclear'};
  const ask:Correction={kind:'ask',field:target};
  if(againOnly || (old && known!==target) || identify(value)!==target)return ask;
  if(target==='minutes'){
    const minutes=value.match(/^([1-9]\d{0,2}\s*분)/)?.[1];
    if(!minutes || !minutesValue(minutes))return ask;
    return {kind:'replace',field:target,value:minutes};
  }
  return {kind:'replace',field:target,value};
}
