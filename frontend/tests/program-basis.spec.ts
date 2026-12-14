import {expect,test} from '@playwright/test';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {PlanBasis} from '../src/studio/PlanBasis';
import {applyAlternative,blankMember,editPlan,generatePlan,proposeAlternatives,restorePlan,type Member,type Plan} from '../src/studio/model';
import {doseOptions} from '../src/studio/resistanceDose';

const start='2026-12-16';
const fact={status:'confirmed' as const,source:'합성 면담',confirmedAt:'2026-12-14',value:'실내 운동 가능'};
function member():Member {
  return {...blankMember(),age:37,goal:'strength',experience:'맨몸 운동 경험',activity:'일상 산책',
    daysPerWeek:2,minutes:45,equipment:['맨몸','자전거'],health:fact,information:fact,
    restrictions:{...fact,status:'not_applicable',value:''},
    trainingProfile:{aerobicCardId:null,maxAerobicMinutes:null,maxResistanceSets:null,familiarResistanceIds:[]}};
}
function basis(m:Member,plan:Plan,index=0) {
  return renderToStaticMarkup(createElement(PlanBasis,{member:m,plan,session:plan.sessions[index]}));
}

test('확인한 유산소와 다른 종목이 배정되면 실제 동작과 확인할 내용을 구분한다',()=>{
  const m=member();
  m.goal='body_composition';
  m.trainingProfile!.aerobicCardId='walk';
  m.exerciseChoices=[{cardId:'walk',kind:'exclude',from:start,to:start}];
  const plan=generatePlan(m,start,1);
  const first=basis(m,plan);
  expect(first).toContain('수행을 확인한 유산소 · 걷기');
  expect(first).toContain('현재 유산소 · 고정식 자전거 20분');
  expect(first).toContain('확인한 종목과 다릅니다');
  expect(first).not.toContain('확인한 유산소를 먼저');
  expect(basis(m,plan,1)).not.toContain('확인한 종목과 다릅니다');
});

test('종목 교체와 복원 직후 확인 종목과 현재 회차를 다시 비교한다',()=>{
  const m=member();
  m.goal='body_composition';
  m.trainingProfile!.aerobicCardId='walk';
  const plan=generatePlan(m,start,1), session=plan.sessions[0];
  const [choice]=proposeAlternatives(m,plan,{scope:'exercise',objective:'replace_exercise',sessionId:session.id,
    exerciseId:session.exercises.find(e=>e.cardId==='walk')!.id,reason:'합성 비교',goal:'유산소 유지'});
  const changed=applyAlternative(m,plan,choice);
  expect(basis(m,changed)).toContain('현재 유산소 · 고정식 자전거 20분');
  expect(basis(m,changed)).toContain('확인한 종목과 다릅니다');
  expect(basis(m,changed)).not.toMatch(/제외·수행 불가|선호/);
  expect(basis(m,restorePlan(changed,plan))).toBe(basis(m,plan));
  const removed=editPlan(changed,d=>{d.sessions[0].exercises=session.exercises.filter(e=>e.kind!=='aerobic');});
  expect(basis(m,removed)).toContain('현재 유산소 · 없음');
});

test('전체 횟수와 실제 근력운동 일수를 구분하고 하루에 여러 회차가 있어도 한 날로 센다',()=>{
  const m=member();
  Object.assign(m,{goal:'hypertrophy',recentSessions:1,recentResistanceDays:1,recentWeekEnd:fact.confirmedAt,
    daysPerWeek:4,preferredDaysPerWeek:4});
  const plan=generatePlan(m,start,2);
  expect(basis(m,plan)).toContain('전체 운동 1회 → 4회 · 근력운동 1일 → 4일');
  expect(basis(m,plan)).toContain('전체 횟수·근력운동 일수 증가');
  expect(basis(m,plan)).toContain('합의한 시작량이 없으면 확인한 저항운동도 1세트');
  expect(basis(m,plan)).not.toContain('유산소 기본 시간');
  const reduced=editPlan(plan,d=>{
    d.sessions[1].date=d.sessions[0].date;
    d.sessions[2].exercises=d.sessions[2].exercises.filter(e=>e.kind!=='resistance');
  });
  expect(basis(m,reduced)).toContain('전체 운동 1회 → 4회 · 근력운동 1일 → 2일');
  expect(basis(m,reduced,4)).toContain('근력운동 1일 → 4일');
  const moreDays={...m,recentSessions:4};
  const text=basis(moreDays,generatePlan(moreDays,start,1));
  expect(text).toContain('근력운동 일수 증가');
  expect(text).not.toContain('전체 횟수·근력운동 일수 증가');
});

test('근력운동 일수 미확인은 확인한 동작까지 전부 1세트로 설명하지 않는다',()=>{
  const m=member();
  Object.assign(m,{recentSessions:4,recentResistanceDays:null,recentWeekEnd:fact.confirmedAt,daysPerWeek:3});
  m.trainingProfile!.familiarResistanceIds=['squat'];
  const plan=generatePlan(m,start,2);
  const first=plan.sessions[0].exercises.filter(e=>e.kind==='resistance');
  expect(first.find(e=>e.cardId==='squat')?.sets).toBe(2);
  expect(first.some(e=>e.sets===1)).toBe(true);
  expect(basis(m,plan)).toContain('전체 운동 4회 → 3회 · 근력운동 일수 미확인 → 3일');
  expect(basis(m,plan)).toContain('수행 확인과 유효한 기록이 모두 없는 동작을 1세트');
  expect(basis({...m,goal:'fitness'},plan)).not.toContain('1세트부터');
});

test('현재 계획의 횟수로 새 초안의 시작 세트를 추정하지 않는다',()=>{
  const m=member();
  m.trainingProfile!.familiarResistanceIds=['squat'];
  Object.assign(m,{recentSessions:2,recentResistanceDays:2,preferredDaysPerWeek:2,recentWeekEnd:fact.confirmedAt});
  const plan=generatePlan(m,start,1);
  const one={...m,recentSessions:1,recentResistanceDays:1,preferredDaysPerWeek:1};
  const fresh=generatePlan(one,start,1);
  expect(fresh.sessions).toHaveLength(1);
  expect(fresh.sessions[0].exercises.filter(e=>e.kind==='resistance').every(e=>e.sets===2)).toBe(true);
  expect(basis(one,plan)).toContain('전체 운동 1회 → 2회 · 근력운동 1일 → 2일');
  expect(basis(one,plan)).toContain('새 초안 기준 · 주 1회');
  expect(basis(one,plan)).not.toContain('1세트부터');
  const zero={...m,recentResistanceDays:0,preferredDaysPerWeek:null};
  expect(()=>generatePlan(zero,start,1)).toThrow(/희망 횟수/);
  expect(basis(zero,plan)).toContain('희망 횟수를 직접 정하세요');
  expect(basis(zero,plan)).not.toContain('1세트부터');
  const limited={...m,preferredDaysPerWeek:null,availableWeekdays:[3]};
  expect(basis(limited,plan)).toContain('새 초안 기준 · 주 1회');
  expect(basis({...limited,preferredDaysPerWeek:2},plan)).toContain('가능한 요일과 횟수를 확인하세요');
});

test('연속 운동일의 실제 날짜와 공통 목적을 주 경계와 편집 뒤에도 대조한다',()=>{
  const m=member();
  m.availableWeekdays=[2,3];
  m.trainingProfile!.familiarOnly=true;
  m.trainingProfile!.familiarResistanceIds=['squat'];
  const plan=generatePlan(m,start,2);
  expect(basis(m,plan,1)).toContain('다음 날 2026-12-23');
  expect(basis(m,plan,2)).toContain('전날 2026-12-22');
  expect(basis(m,plan,2)).toContain('겹치는 저항운동·목적 · 하체 밀기');
  const moved=editPlan(plan,d=>{d.sessions[2].date='2026-12-24';});
  expect(basis(m,moved,2)).not.toContain('연속 운동일');
  m.trainingProfile!.familiarResistanceIds.push('bridge','wall-push','bird-dog');
  expect(basis(m,generatePlan(m,start,2),2)).toContain('저항운동 목적이 겹치지 않습니다');
});

test('공백·유니코드 표기 차이는 같은 운동으로 비교하되 장비가 바뀌면 확인 목록과 구분한다',()=>{
  const m=member();
  m.availableWeekdays=[2,3];
  m.trainingProfile!.familiarOnly=true;
  m.trainingProfile!.familiarResistanceIds=['squat'];
  const plan=generatePlan(m,start,2);
  for (const name of ['맨몸스쿼트','맨몸 스쿼트'.normalize('NFD'),'맨몸 스쿼트 (맨몸)']) {
    const edited=editPlan(plan,d=>{
      const ex=d.sessions[2].exercises.find(e=>e.cardId==='squat')!;
      Object.assign(ex,{name,cardId:'custom',purpose:'하체밀기'.normalize('NFD')});
    });
    for (const index of [1,2]) {
      const text=basis(m,edited,index);
      expect(text).toContain('겹치는 저항운동·목적');
      expect(text).toContain('수행 확인 목록과 일치 ·');
    }
    const different=editPlan(edited,d=>{d.sessions[2].exercises.find(e=>e.cardId==='custom')!.equipment='덤벨';});
    expect(basis(m,different,2)).toContain('수행 확인 목록과 일치하는 저항운동이 없습니다');
  }
});

test('최근 운동 횟수보다 근력운동 일수가 많으면 새 초안 횟수 산정을 보류한다',()=>{
  const m={...member(),recentSessions:2,recentResistanceDays:2,recentWeekEnd:fact.confirmedAt};
  const p=generatePlan(m,start,2);
  m.recentSessions=1;
  expect(()=>generatePlan(m,start,2)).toThrow();
  expect(basis(m,p)).toContain('최근 근력운동 일수와 전체 운동 횟수를 대조하세요.');
  expect(basis(m,p)).not.toContain('새 초안 기준 · 주 1회');
});

test('현재 회원의 확인일 뒤 수행 기록을 기존 합의와 일치한다고 표시하지 않는다',()=>{
  const m=member();
  const dose={sets:2,reps:6,restSeconds:90};
  m.trainingProfile!.familiarResistanceIds=['squat'];
  m.trainingProfile!.resistanceRecords=[{cardId:'squat',equipmentKey:doseOptions(m,'squat')[0].key,
    performedOn:'2026-12-12',source:'합성 관찰',observed:dose,start:dose}];
  const plan=generatePlan(m,start,1);
  expect(basis(m,plan)).toContain('시작량 일치');
  const earlier={...m,information:{...fact,confirmedAt:'2026-12-11'}};
  expect(basis(earlier,plan)).toContain('시작량 확인 필요');
  expect(basis(earlier,plan)).not.toContain('시작량 일치');
  const backdated=editPlan(plan,d=>{d.startDate='2026-12-11';});
  expect(basis(m,backdated)).toContain('시작량 확인 필요');
  expect(basis(m,backdated)).not.toContain('시작량 일치');
});
