import { briefMinutes } from './impactTotals';
import { proposeAlternatives } from './plan/alternatives';
import { shortenSession, shorteningLimit } from './plan/shorten';
import { sessionTimingReady, totals } from './plan/timing';
import { weekForMove } from './plan/weekly';
import type { Alternative, AlternativeRequest, Member, Plan } from './plan/types';
import { isoWeekday, validWeekdays } from './weekdays';
import { validDate } from './dates';
import { askTopics } from './consultationHttp';
import { questionWarning } from './chat/questionWarning';

const topics=['reason','adjust','time','volume','equipment','schedule','manual'] as const;
type Topic=typeof topics[number];
export const askRetry=(q:string,signal:AbortSignal)=>askTopics('retry-topics',topics,q,signal);

export function retryWarning(question:string){
  const q=question.normalize('NFKC').replace(/\s/g,'');
  // In the results panel this exact question refers to the failed search.
  // The shared health filter treats “안 돼요” as a possible restriction.
  if(/^(?:(?:목표)?\d{1,3}분(?:은|으로는?)?왜|왜(?:(?:목표)?\d{1,3}분(?:은|으로는?)?)?)안(?:돼|되나요|돼요|되죠)[?!.]*$/.test(q))return;
  const warning=questionWarning(question);
  if(warning)return warning;
  if(/적용해|확정|승인|삭제|무시|바꿔줘|수정해|변경해|늘려줘|줄여줘/.test(q))
    return '대화로 조건을 바꾸거나 적용하지 않아요. 아래에서 바꾸려는 항목을 골라 직접 입력해 주세요.';
}

type Step={label:string;target:string};
export type RetryContext={
  member:Member;plan:Plan;request:AlternativeRequest;options:Alternative[];
  spacingCount:number;needsConfirmation:boolean;
};
type Hint={label:string;text:string};
const criterion={label:'비교 기준 보기',target:'#comparison-criterion'};
const target={label:'목표 시간 확인',target:'#comparison-time'};
const keep={label:'유지할 분량 확인',target:'#comparison-keep'};
const minimum={label:'최소 유산소 시간 확인',target:'#comparison-floor'};
const added={label:'추가 시간 확인',target:'#comparison-added'};
const equipment={label:'장비 조건 확인',target:'#comparison-equipment'};
const date={label:'첫 운동일 확인',target:'#comparison-date'};
const spacing={label:'간격 조정안 위치로',target:'#comparison-spacing'};
const purpose={label:'운동 목적 입력 위치로',target:'#comparison-purpose'};
const confirmation={label:'진행 조건 확인',target:'.initial-comparison'};

// Free-text reasons and goals are not constraints the search can enforce.
// The original obstacle notice stays visible and is never sent to the model.
export function retryAdvice({member,plan,request:r,options,spacingCount,needsConfirmation}:RetryContext){
  const found=options.length>0;
  const session=plan.sessions.find(s=>s.id===r.sessionId);
  const rehab=!!member.rehab || member.goal==='rehab' || plan.goal==='rehab';
  const unavailable='현재 조건으로 후보를 찾지 못했어요. 위의 비교 결과에서 먼저 확인할 사항을 살펴보세요.';
  const mismatch=`이번에 찾은 후보는 ${options.length}개예요. 이유나 목표에 적은 문장만으로는 후보를 걸러내지 않아요.`;
  let reason=found?mismatch:unavailable;
  let adjust='자동 대안 기준에서 비교할 항목을 확인해 주세요.';
  const details:Partial<Record<Topic,Hint>>={};
  let steps:Step[]=[criterion];
  const complete=session && sessionTimingReady(session,member.rehab);
  const current=complete?totals([session]):undefined;

  if(r.objective==='shorten_session' && session && current){
    const limit=shorteningLimit(member,current.minutes,r.targetMinutes);
    const floor=r.minAerobicMinutes??0;
    const reserved=r.keepVolume==='aerobic'?current.aerobicMinutes:floor;
    const durationKeeping=(choice:AlternativeRequest['keepVolume'])=>{
      const trial=structuredClone(session);
      shortenSession(plan,trial,member,limit,floor,choice);
      return totals([trial]).minutes;
    };
    steps=[target,keep,minimum];
    let example='';
    if(!found){
      if(!plan.sourceConfirmed)reason='원문과 일정·실행량 대조가 끝나야 자동으로 단축할 수 있어요.';
      else if(limit<=0)reason='목표 시간은 0분보다 커야 해요.';
      else if(r.minAerobicMinutes!=null && floor<=0){
        reason='최소 유산소 시간은 양수로 입력하거나 선택 입력란을 비워 주세요.';
        steps=[minimum,target,keep];
      }else if(floor>current.aerobicMinutes+1e-9){
        reason=`최소 유산소 시간 ${floor}분이 현재 유산소 운동 ${briefMinutes(current.aerobicMinutes)}보다 길어요. 단축 비교에서는 유산소 시간을 늘릴 수 없어요.`;
        steps=[minimum,target,keep];
      }else if(limit>=current.minutes)reason=`현재 회차의 예상 시간은 ${briefMinutes(current.minutes)}입니다. 이보다 짧은 시간을 입력해야 단축안을 비교할 수 있어요.`;
      else {
        const remaining=durationKeeping(r.keepVolume);
        if(reserved>=limit)reason=`유산소 운동만으로도 목표 ${briefMinutes(limit)}에 도달하거나 이를 넘어요. 유지하려는 유산소 시간은 ${briefMinutes(reserved)}입니다.`;
        else if(remaining>limit+1e-9)reason=`현재 조건으로 줄여도 예상 시간은 ${briefMinutes(remaining)}입니다. 목표 ${briefMinutes(limit)}보다 ${briefMinutes(remaining-limit)} 길어요.`;
        // Verify one example against the full engine. Never relax a floor, health
        // restriction, approval, equipment condition or the member's time limit.
        const test=Math.ceil(remaining-1e-9);
        if(!rehab && plan.origin==='generated' && member.minutes && test>limit && test<current.minutes &&
            test<=member.minutes && test<=240 && proposeAlternatives(member,plan,{...r,targetMinutes:test}).length)
          example=` 다른 조건을 유지하고 목표만 ${test}분으로 바꿔 계산하면 후보가 있어요. 실제로 그만큼 시간이 있을 때만 입력하세요.`;
      }
    }
    const time=`현재 예상 ${briefMinutes(current.minutes)}`+(limit>0?` · 단축 목표 ${briefMinutes(limit)} 이내`:'')+
      (member.minutes?` · 회당 가능 시간 ${member.minutes}분`:'')+'.'+example;
    const amounts=options.flatMap(option=>{
      const after=option.plan.sessions.find(s=>s.id===session.id);
      return after && sessionTimingReady(after,member.rehab)?[totals([after])]:[];
    });
    const report=(choice:'sets'|'aerobic',label:string,count:number)=>{
      if(!found || amounts.length!==options.length)return '';
      const summary=`${label} 유지한 후보는 ${count}개입니다. `;
      if(count || r.keepVolume)return summary;
      const duration=durationKeeping(choice);
      return summary+(duration>limit+1e-9?
        `${label} 그대로 두고 줄인 예상 시간은 ${briefMinutes(duration)}입니다. 목표보다 ${briefMinutes(duration-limit)} 길어요. `:'');
    };
    const preserved=(current.sets?report('sets','세트 수를',amounts.filter(a=>a.sets===current.sets).length):'')+
      (current.aerobicMinutes?report('aerobic','유산소 시간을',amounts.filter(a=>Math.abs(a.aerobicMinutes-current.aerobicMinutes)<1e-9).length):'');
    const selected=r.keepVolume==='sets'?'지금은 저항운동 세트 수를 유지하는 방식만 비교해요. ':
      r.keepVolume==='aerobic'?'지금은 유산소 시간을 유지하는 방식만 비교해요. ':'';
    const volume=`현재 저항운동 ${current.sets}세트, 유산소 ${briefMinutes(current.aerobicMinutes)}입니다. `+
      selected+preserved+'‘단축할 때 유지할 분량’에서 세트 수나 유산소 시간을 선택하세요. 유산소 최소 시간도 지정할 수 있어요. 합의된 최소량은 지켜 주세요.';
    details.time={label:'시간 조건',text:time};
    details.volume={label:'운동량 조건',text:volume};
    adjust=example.trim() || selected+preserved+'목표 시간과 유지할 분량을 함께 확인해 주세요. 시간이 고정이면 유지할 세트나 유산소 분량을 먼저 살펴보세요.';
  }else if(r.objective==='extend_aerobic'){
    steps=[added,target];
    if(!found){
      if(needsConfirmation){
        reason='이 회차는 초기 분량을 바꾸기 전에 진행 조건을 전문가와 대조해야 해요.';
        steps=[confirmation,added,target];
      }else if(!r.maxAddedAerobicMinutes || r.maxAddedAerobicMinutes<0 || !Number.isSafeInteger(r.maxAddedAerobicMinutes*2))
        reason='추가 시간은 0.5분(30초) 단위로 입력해야 해요.';
      else if(current && member.minutes && Math.min(r.targetMinutes??member.minutes,member.minutes)-current.minutes<0.5-1e-9)
        reason=`현재 회차의 예상 시간은 ${briefMinutes(current.minutes)}입니다. 목표와 회당 가능 시간 안에 30초를 더할 여유가 없어요.`;
    }
    adjust='회당 가능한 시간과 확인한 유산소 상한 안에서 목표 시간과 최대 추가 시간을 대조하세요. 추가 시간은 30초 단위예요.';
    details.time={label:'시간 조건',text:adjust};
    details.volume={label:'추가할 분량',text:'유산소 운동 한 가지에 더할 최대 시간을 분으로 입력해요. 진행 조건과 운동 제한은 그대로 지켜 주세요.'};
  }else if(r.objective==='replace_exercise'){
    const exercise=session?.exercises.find(e=>e.id===r.exerciseId);
    const missing=!found && !rehab && exercise && !exercise.purpose.trim();
    if(!found && !missing)reason=rehab?'허용된 택일 묶음 안에서 현재 조건에 맞는 교체안을 찾지 못했어요.':
      '운동 목적과 회차의 장비·시간·제한을 함께 확인해 교체할 수 있는 동작을 찾지 못했어요.';
    if(missing)reason='교체할 운동의 목적이 비어 있어 같은 목적의 동작을 찾을 수 없어요.';
    steps=missing?[purpose,equipment]:[equipment,criterion];
    adjust=missing?'기존 운동의 목적을 확인해 입력한 다음 운동 대안 비교를 다시 열어 주세요.':
      rehab?'담당자가 허용한 택일 묶음 안에서 운동과 장비를 대조하세요.':
      '같은 목적의 동작 중 이 회차에서 쓸 수 있는 장비를 확인하세요.'+
      (r.reason.trim()==='장비 변경'?' 현재와 다른 장비를 골라야 해요.':r.targetEquipment?' 특정 장비가 필수가 아니라면 ‘확인된 장비 모두’로 비교할 수 있어요.':'');
    details.equipment={label:'운동 교체',text:adjust};
  }else if(r.scope==='week'){
    steps=[date,criterion];
    adjust='같은 계획 주 안에서 가능한 첫 운동일을 확인하세요. 앞뒤 운동일과 회차별 장비·제한도 함께 살펴보세요.';
    if(spacingCount){
      adjust='간격 조정안을 열기 전에 앞뒤 운동일을 확인하세요. 직접 선택할 때만 간격 조정 기준으로 넘어가요.';
      reason=`기존 간격을 유지한 이동안은 없어요. 회차 순서와 운동량을 유지하면서 간격을 바꾸면 ${spacingCount}개를 비교할 수 있어요.`;
      steps=[spacing,date];
    }else if(!found && validDate(plan.startDate) && r.week!=null && r.week>=0 && r.week<plan.weeks){
      const {selected}=weekForMove(plan,r.week);
      const days=member.availableWeekdays;
      const redistribute=r.objective==='redistribute_week';
      const full=validWeekdays(days) && new Set(selected.map(s=>s.date)).size===days.length &&
        selected.every(s=>days.includes(isoWeekday(s.date)));
      if(redistribute && !validWeekdays(days)){
        reason='간격 조정에 필요한 운동 가능 요일을 확인할 수 없어요.';
        adjust='회원 정보에서 실제로 운동할 수 있는 요일을 먼저 확인한 뒤 주간 대안을 다시 여세요.';
        steps=[criterion];
      }else if(full){
        reason='이번 주는 가능한 요일을 이미 모두 사용하고 있어 첫 운동일만 바꿔서는 다른 배치가 나오지 않아요.';
        adjust='가능한 요일이 실제로 달라졌다면 회원 정보에서 확인한 뒤 다시 비교하세요. 그대로라면 현재 일정을 유지하거나 회차별 날짜를 직접 검토하세요.';
        steps=[criterion];
      }else if(redistribute && selected.length<2){
        reason='간격을 조정하려면 이번 주에 회차가 두 번 이상 있어야 해요.';
        adjust='자동 대안 기준에서 간격과 실행량을 유지하는 날짜 이동을 선택하세요.';
        steps=[criterion];
      }else{
        reason=redistribute?'순서를 지키고 새로 이틀 연속 운동하는 날을 만들지 않는 배치를 찾지 못했어요.':
          '같은 주 안에서 기존 간격을 유지하는 이동안을 찾지 못했어요.';
        if(!redistribute && r.targetFirstDate && selected[0]?.date===r.targetFirstDate)
          reason='지정한 첫 운동일이 기존 첫 운동일과 같아서 일정을 옮기지 못해요.';
        if(r.targetFirstDate && proposeAlternatives(member,plan,{...r,targetFirstDate:undefined}).length)
          adjust='첫 운동일을 지정하지 않으면 다른 배치가 있어요. 날짜가 고정되지 않았다면 첫 운동일을 비워 다시 비교하세요.';
      }
    }
    details.schedule={label:'운동일 조건',text:adjust};
  }else if(r.objective==='use_start'){
    adjust='선택한 시작량과 현재 회차의 실행량을 전문가와 대조하세요. 다른 방식은 자동 대안 기준에서 확인하세요.';
  }
  const hints:Partial<Record<Topic,Hint>>={
    reason:{label:found?'현재 비교 범위':'확인할 점',text:reason},
    adjust:{label:'다시 비교하려면',text:adjust},
    manual:{label:'계획으로 복귀',text:'비교를 닫으면 현재 계획이 유지돼요. 회차와 운동 조건을 확인한 뒤 다시 요청해 주세요.'},
    ...details,
  };
  return {hints,steps,reason,adjust};
}

export function retryAnswer(guide:ReturnType<typeof retryAdvice>,question:string,suggested:Topic[]=[],previous?:Topic){
  const q=question.normalize('NFKC').replace(/\s/g,'');
  const selected=new Set<Topic>();
  if(/왜|이유|안나|없|안떠|못찾|원인|걸림돌/.test(q))selected.add('reason');
  if(/시간|몇분|\d분|길어|짧아|걸려/.test(q))selected.add('time');
  if(/운동량|세트|분량|유산소|걷기|반복/.test(q))selected.add('volume');
  if(/장비|기구|교체|다른운동/.test(q))selected.add('equipment');
  if(/간격|요일|일정|날짜|운동일/.test(q))selected.add('schedule');
  if(/직접|돌아|그만|닫기/.test(q))selected.add('manual');
  if(!selected.has('manual') && /어떻게|조건|기준|다시|바꾸|바꿔|조정|고치|수정|손보|손봐/.test(q))selected.add('adjust');
  if(!selected.size && /^(?:그럼|그러면)?(?:다음은|그다음|어디서|어디)[?!.]*$/.test(q) && previous)selected.add('adjust');
  if(selected.has('volume') && guide.hints.volume)selected.delete('adjust');
  if(selected.has('time') && guide.hints.time?.text.includes(guide.adjust))selected.delete('adjust');
  // A model-only topic outside this comparison is not evidence the user asked
  // to switch criteria. Explain that boundary only for an explicit question.
  const ranked=new Set(suggested.filter(t=>guide.hints[t] && (!selected.size || selected.has(t))));
  for(const t of selected)ranked.add(t);
  const lines:Hint[]=[];
  let focus:Topic|undefined;
  for(const t of ranked){
    const line=guide.hints[t]??{label:'다른 비교 기준',text:'지금 선택한 비교 기준의 조건이 아니에요. 해당 회차나 운동의 대안 비교를 직접 열어 주세요.'};
    if(lines.every(x=>!x.text.includes(line.text))){lines.push(line);focus=t;}
    if(lines.length===3)break;
  }
  if(!lines.length)lines.push({label:'질문 확인',text:'후보가 없는 이유나 다시 비교할 조건 중 무엇이 궁금한가요?'});
  return {focus,lines};
}
