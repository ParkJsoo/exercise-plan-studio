import { addDays } from '../dates';
import { doseText } from '../resistanceDose';
import { canonical } from '../restoreDraft';
import { sessionEnvironment } from '../sessionEquipment';
import { CARDS } from './catalog';
import { draftAerobicMinutes } from './generate';
import { confirmedTraining } from './member';
import { comparePriority, draftPriority } from './priority';
import { draftResistanceDose } from './resistance';
import { movementReasons, usableResistance } from './selection';
import { GOAL_LABELS, type Exercise, type Member, type Plan, type Session } from './types';

const amount=(e:Exercise)=>e.kind==='resistance' ? doseText(e) : e.minutes+'분';
const settings=(e:Exercise)=>canonical([e.equipment,e.tools,e.allocation]);

// Describe observable changes separately from the rules for the new draft.
// Never print raw notes, record sources, or private identifiers.
export function changedInputs(old:Member,next:Member) {
  const changes:string[]=[];
  if(old.goal!==next.goal)changes.push(GOAL_LABELS[old.goal]+' → '+GOAL_LABELS[next.goal]);
  if(old.minutes!==next.minutes)changes.push('가능 시간 '+old.minutes+'분 → '+next.minutes+'분');
  const inputs=(m:Member)=>{
    const p=m.trainingProfile;
    return {
      '희망 시간':m.preferredMinutes,
      '운동 일정':[m.daysPerWeek,m.preferredDaysPerWeek,m.availableWeekdays],
      '장소·장비':[m.inventory,m.tools,[...m.equipment].sort()],
      '운동 선호·제외':m.exerciseChoices?.map(({cardId,kind,from,to})=>[cardId,kind,from,to]),
      '순서·배분':[p?.leadResistanceId,p?.mixedPriority],
      '확인 동작':[p?.familiarResistanceIds??[],!!p?.familiarOnly,p?.aerobicCardId],
      '최근 운동 빈도':[m.recentWeekEnd,m.recentSessions,m.recentResistanceDays],
      '수행 기록·시작량':[p?.resistanceRecords??[],p?.startAerobicMinutes],
      '분량 상한':[p?.maxAerobicMinutes,p?.maxResistanceSets],
      '기본 정보·활동':[m.age,m.information,m.experience,m.activity],
      '건강·제한':[m.health,m.restrictions],
    };
  };
  const a=inputs(old),b=inputs(next);
  for(const key of Object.keys(a) as (keyof typeof a)[])
    if(canonical(a[key])!==canonical(b[key]))changes.push(key+' 변경');
  return changes;
}

function rationale(member:Member,plan:Plan,session:Session,e:Exercise) {
  const profile=confirmedTraining(member)?member.trainingProfile:undefined;
  const frequency=plan.sessions.length/plan.weeks;
  if(e.kind==='mobility')return '';
  if(e.kind==='aerobic'){
    if(profile?.startAerobicMinutes!=null)return '합의한 유산소 시작량';
    const base=draftAerobicMinutes(member,frequency);
    const cap=profile?.maxAerobicMinutes;
    const target=Math.min(base,cap??base);
    return [profile?.aerobicCardId===e.cardId && '수행 확인',base<20?'운동 횟수 증가로 기본 '+base+'분':'기본 '+base+'분',
      cap!=null && '상한 '+cap+'분',e.minutes!<target && '회당 시간에 맞춰 단축'].filter(Boolean).join(' · ');
  }
  const yesterday=plan.sessions.find(s=>s.date===addDays(session.date,-1));
  const repeated=!!yesterday?.exercises.some(x=>x.kind==='resistance' && x.purpose===e.purpose);
  const {base,dose,reason,record,start,practiced}=draftResistanceDose(member,session,e,plan.startDate,frequency,repeated);
  if(start)return '같은 동작·장비에 합의한 시작량';
  const unlinked=!record && profile?.resistanceRecords?.find(row=>row.cardId===e.cardId);
  return [unlinked && (unlinked.historyOnly?'보관용 기록 미적용':'이 회차에 기록 분량 미적용 · 수행일과 장비 조건 확인'),
    record?'수행 '+record.performedOn+' · '+doseText(record.observed):practiced?'동작 수행 확인':'',
    reason==='기본 세트'?base.sets+'세트 기준':reason,GOAL_LABELS[plan.goal]+' 기본 '+base.reps+'회',
    record && doseText(base)!==doseText(dose) && '수행 기록에 맞춰 조정',
    e.sets!<dose.sets! && '회당 시간에 맞춰 세트 축소'].filter(Boolean).join(' · ');
}

export function sessionDecision(member:Member,plan:Plan,session:Session,prior?:Session) {
  const env=sessionEnvironment(member,session);
  const verified=confirmedTraining(member);
  const {priority,cardioFirst}=draftPriority(member);
  const notes=comparePriority(member,plan,session);
  if(!verified)notes.push('기본 정보·환경 확인 전입니다. 수행 정보와 분량 상한의 적용 여부를 확인하세요.');
  if(!priority && (plan.goal==='fitness'||plan.goal==='body_composition')){
    notes.push(cardioFirst?'체성분 관리 · 확인한 유산소 종목이 있어 유산소 시간 우선':
      plan.goal==='body_composition'?'확인한 유산소 종목이 없어 체력 증진과 같은 순서와 배분을 사용합니다.':
      '체력 증진 · 저항운동 먼저');
  }
  if(verified){
    const confirmed=CARDS.find(c=>c.id===member.trainingProfile?.aerobicCardId);
    const actual=session.exercises.find(e=>e.kind==='aerobic');
    if(confirmed && actual && actual.cardId!==confirmed.id)
      notes.push('수행 확인은 '+confirmed.name+' · '+actual.name+' 수행 여부를 다시 확인하세요.');
    notes.push(...movementReasons(member,session));
  }
  const removed=prior?.exercises.filter(e=>!session.exercises.some(x=>x.cardId===e.cardId))??[];
  for(const e of removed){
    const card=CARDS.find(c=>c.id===e.cardId);
    if(card && !usableResistance(env,card) && !notes.some(n=>n.startsWith(e.name+' · ')))
      notes.push(e.name+' · '+(e.cardId==='wall-push'?'벽':e.equipment)+' 사용 조건 미충족');
  }
  if(!session.exercises.some(e=>e.kind==='aerobic') && (plan.goal==='strength'||plan.goal==='hypertrophy'))
    notes.push(GOAL_LABELS[plan.goal]+' · 합의한 유산소 시작량이 없어 저항운동 위주로 구성합니다.');
  const rows=session.exercises.map((e,i)=>{
    const index=prior?.exercises.findIndex(x=>x.cardId===e.cardId)??-1;
    const old=prior?.exercises[index];
    const changes:string[]=[];
    if(old){
      if(index!==i)changes.push((index+1)+'번 → '+(i+1)+'번');
      if(settings(old)!==settings(e)||prior?.placeId!==session.placeId)changes.push('장소·장비 조건 변경');
      if(old.intensity!==e.intensity||old.load!==e.load)changes.push('강도·부하 안내 변경');
    }
    if(!old && prior){
      const other=removed.find(x=>x.kind===e.kind && x.purpose===e.purpose);
      if(other)changes.push('같은 목적 · '+other.name+' → '+e.name);
    }
    return {exercise:e,changes,reason:rationale(member,plan,session,e),
      status:!prior?'':!old?'추가':amount(old)===amount(e)?'분량 유지':'분량 변경',
      dose:old && amount(old)!==amount(e)?amount(old)+' → '+amount(e):amount(e)};
  });
  return {limit:member.preferredMinutes??member.minutes,notes,rows,removed:removed.map(e=>e.name+' ('+e.equipment+') · '+amount(e))};
}
