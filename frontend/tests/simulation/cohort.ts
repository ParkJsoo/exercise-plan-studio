import { selectedPerformance } from '../../src/studio/responseHistory';
import { addDays, blankMember, CARDS, type Member } from '../../src/studio/model';
import { doseOptions, type ResistanceRecord } from '../../src/studio/resistanceDose';
import { emptyResponse, type TrainingResponse } from '../../src/studio/trainingResponse';

// Each six-week block starts with a fresh comparison. Only the last
// observation can pause a week. Rotate whole blocks, never individual labels.
const blocks = [
  ['usual','margin','repeat','fatigue','usual','usual'],
  ['usual','hard','usual','margin','repeat','pain'],
  ['usual','margin','repeat','usual','fatigue','conflict'],
  ['usual','usual','margin','repeat','usual','partial'],
] as const;
type Signal = typeof blocks[number][number];
const expected = {
  usual:'maintain', margin:'maintain', repeat:'increase', fatigue:'reduce', hard:'reduce',
  pain:'hold', partial:'hold', conflict:'check',
} as const;

const goals = ['fitness','strength','body_composition','hypertrophy'] as const;
const movements = ['squat','push-up','machine-seated-row','machine-leg-press'];
const schedules = [[1,4],[2,5],[1,3,5]];
const levels = [
  {sets:1,reps:8,restSeconds:60}, {sets:2,reps:10,restSeconds:75},
  {sets:3,reps:12,restSeconds:90}, {sets:4,reps:9,restSeconds:105},
];

export const cohort = goals.flatMap(goal=>movements.flatMap(cardId=>schedules.flatMap((days,schedule)=>
  ['rir','rpe'].flatMap(scale=>levels.flatMap((initial,level)=>blocks.map((_,path)=>({
    goal, cardId, days, scale, initial, path,
    age:[22,39,57,74][(level+path)%4], minutes:[35,45,55][(schedule+path)%3],
    target:scale==='rir' ? [2,3,4][(level+schedule)%3] : [6,7,8][(level+schedule)%3],
  })))))));
export type Profile = typeof cohort[number];
export type Amount = typeof levels[number];
export const weeks = blocks.length*blocks[0].length;
export const day = (offset:number)=>addDays('2026-06-29',offset);

function feedback(p:Profile,signal:Signal,checkedOn:string,priorOn:string):TrainingResponse {
  const extra = signal==='margin' || signal==='repeat' ? 1 : signal==='hard' ? -1 : 0;
  const scale = p.scale==='rir' ? {rir:p.target+extra,targetRir:p.target} : {rpe:p.target-extra,targetRpe:p.target};
  return {
    ...emptyResponse(), ...scale, completed:true, sameLoad:true, checkedOn,
    priorOn:signal==='repeat' ? priorOn : '',
    fatigue:signal==='fatigue' ? 'high' : 'usual', pain:signal==='pain' ? 'new' : 'none',
    recovery:signal==='partial' ? 'partial' : 'ready',
    ...signal==='conflict' ? {rir:4,targetRir:3,rpe:8,targetRpe:7} : {},
  };
}

export function observation(p:Profile,week:number,amount:Amount,performedOn:string,priorOn:string,paused:boolean) {
  const block = blocks[(p.path+Math.floor(week/6))%blocks.length];
  const signal = block[week%6];
  const startDate = day(7*week), confirmedAt = day(7*week-1);
  const fact = {status:'confirmed' as const,source:'합성 면담',confirmedAt};
  const card = CARDS.find(c=>c.id===p.cardId)!;
  const member:Member = {
    ...blankMember(), revision:week+1, goal:p.goal,age:p.age,minutes:p.minutes,
    daysPerWeek:p.days.length, preferredDaysPerWeek:p.days.length, availableWeekdays:[...p.days],
    equipment:[...new Set(['맨몸',card.equipment])], activity:paused?'지난주 보류 후 재확인':'실내 운동',
    experience:card.name+' 수행 경험', recentWeekEnd:confirmedAt,
    recentSessions:paused?0:p.days.length, recentResistanceDays:paused?0:p.days.length,
    information:{...fact,value:'수행과 환경 대조'},health:{...fact,value:'현재 상태 확인'},
    restrictions:{...fact,value:'',status:'not_applicable'},
  };
  const row:ResistanceRecord = {
    cardId:p.cardId,equipmentKey:doseOptions(member,p.cardId)[0].key,source:'합성 수행 기록',
    performedOn,observed:{...amount},start:null,response:feedback(p,signal,confirmedAt,priorOn),
  };
  if (row.response!.priorOn) Object.assign(row.response!,selectedPerformance(member,row,{
    performedOn:priorOn,checkedOn:day(7*(week-1)-1),
  }));
  member.trainingProfile = {resistanceRecords:[row],familiarResistanceIds:[p.cardId],familiarOnly:true,
    aerobicCardId:null,maxAerobicMinutes:null,maxResistanceSets:null};
  // Following a pause the simulated reviewer checks the old performance
  // again, with zero sessions in the interval and a one-set restart.
  const kind = paused && amount.sets>1 ? 'reduce' : expected[signal];
  const dose = kind==='hold' || kind==='check' ? undefined : {
    ...amount,sets:paused?1:amount.sets,reps:amount.reps+(signal==='repeat'?1:signal==='hard'||signal==='fatigue'?-1:0),
  };
  return {member,row,startDate,signal,kind,dose};
}
