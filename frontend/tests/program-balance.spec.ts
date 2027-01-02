import {expect,test} from '@playwright/test';
import {blankMember,daysBetween,generatePlan,reviewPlan,sessionMinutes,totals,type Member,type Session} from '../src/studio/model';

const start='2026-12-16';
function setup(goal:Member['goal'],days=[1,2,3]):Member {
  const fact={status:'confirmed' as const,value:'장소와 장비 확인',source:'합성 상담',confirmedAt:'2026-12-14'};
  return {...blankMember(),age:24,goal,experience:'머신 운동',activity:'규칙적 실내 운동',
    equipment:['맨몸','체스트 프레스 머신','시티드 로우 머신','레그 프레스 머신'],
    daysPerWeek:days.length,availableWeekdays:days,minutes:60,recentWeekEnd:fact.confirmedAt,
    recentSessions:days.length,recentResistanceDays:days.length,health:fact,information:fact,
    restrictions:{...fact,status:'not_applicable',value:''}};
}
const lifts=(s:Session)=>s.exercises.filter(e=>e.kind==='resistance');

test('주가 바뀌어도 연속일에는 이미 배치한 두 하체 패턴을 번갈아 사용한다',()=>{
  for(const goal of ['strength','hypertrophy'] as const) for(const days of [[1,2,3],[1,2,3,4,5],[1,2,3,4,6],[1,2,3,5,6],[1,2,3,6,7]]) {
    const m=setup(goal,days),p=generatePlan(m,start,4);
    const weeks=Array.from({length:4},(_,i)=>p.sessions.slice(i*days.length,(i+1)*days.length));
    expect(weeks.map(w=>totals(w).sets)).toEqual(Array(4).fill(days.length===3?12:days.includes(4)&&days.includes(6)?22:20));
    for(const w of weeks) expect(new Set(w.flatMap(lifts).map(e=>e.purpose)).size).toBe(4);
    for (const [i,s] of p.sessions.entries()) {
      expect(sessionMinutes(s)).toBeLessThanOrEqual(m.minutes!);
      if(i && daysBetween(p.sessions[i-1].date,s.date)===1)
        expect(lifts(s).some(e=>lifts(p.sessions[i-1]).some(other=>other.purpose===e.purpose))).toBe(false);
    }
    expect(reviewPlan(m,p).findings.filter(f=>f.blocking)).toEqual([]);
  }
});

test('같은 목적의 시연 종목이 여러 개여도 보완할 목적 가짓수는 같다',()=>{
  const m=setup('hypertrophy');
  m.trainingProfile={familiarResistanceIds:['machine-chest-press','wall-push'],familiarOnly:false,
    maxResistanceSets:null,maxAerobicMinutes:null,aerobicCardId:null};
  for(const prefer of [false,true]){
    if(prefer)m.exerciseChoices=[{cardId:'wall-push',kind:'prefer',from:'',to:''}];
    const p=generatePlan(m,start,4);
    expect(p.sessions.map(s=>lifts(s).length)).toEqual(Array(12).fill(2));
    expect(reviewPlan(m,p).findings.filter(f=>f.blocking)).toEqual([]);
  }
});

test('이전 주에 쓴 하체 동작이라도 당일 제외하면 다시 넣지 않는다',()=>{
  const m=setup('hypertrophy');
  m.exerciseChoices=[{cardId:'bridge',kind:'exclude',from:'2026-12-23',to:'2026-12-23'}];
  const p=generatePlan(m,start,2);
  expect(lifts(p.sessions[1]).some(e=>e.cardId==='bridge')).toBe(true);
  expect(lifts(p.sessions[3]).map(e=>e.cardId)).toEqual(['machine-seated-row']);
  expect(reviewPlan(m,p).findings.filter(f=>f.blocking)).toEqual([]);
});

test('같은 목적의 확인 운동을 선호로 교체할 때는 미시연 동작만 한 세트로 비교한다',()=>{
  const m=setup('strength',[3,5]);
  m.exerciseChoices=[{cardId:'wall-push',kind:'prefer',from:'',to:''}];
  const ids=['machine-chest-press'];
  m.trainingProfile={familiarResistanceIds:ids,familiarOnly:false,maxResistanceSets:null,maxAerobicMinutes:null,aerobicCardId:null};
  for (const sets of [1,2]) {
    const p=generatePlan(m,start,2);
    expect(p.sessions.map(s=>lifts(s).find(e=>e.cardId==='wall-push')?.sets)).toEqual(Array(4).fill(sets));
    expect(lifts(p.sessions[0]).find(e=>e.cardId==='machine-seated-row')?.sets).toBe(2);
    expect(reviewPlan(m,p).findings.filter(f=>f.blocking)).toEqual([]);
    ids.push('wall-push');
  }
});
