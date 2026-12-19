import {expect,test} from '@playwright/test';
import {blankMember,generatePlan,type Member} from '../src/studio/model';
import {changedInputs,sessionDecision} from '../src/studio/plan/decisions';
import {doseOptions} from '../src/studio/resistanceDose';

const start='2026-10-05';
const fact={status:'confirmed' as const,source:'합성 자료',confirmedAt:start};
const base:Member={...blankMember(),age:42,minutes:30,daysPerWeek:2,equipment:['맨몸'],
  experience:'실내 운동',activity:'산책 주 2회',information:{...fact,value:'실내 운동 가능'},
  health:{...fact,value:'현재 증상 없음'},restrictions:{...fact,status:'not_applicable',value:''}};
const profile={familiarResistanceIds:['squat'],aerobicCardId:null,maxAerobicMinutes:null,maxResistanceSets:null};

function compare(next:Member,old=base,index=0) {
  const plan=generatePlan(next,start,2);
  const session=plan.sessions[index];
  const before=generatePlan(old,start,2).sessions.find(s=>s.date===session.date);
  return sessionDecision(next,plan,session,before);
}

test('목표가 달라도 같은 배분이면 분량 유지로 표시하고 반복 변경과 구분한다',()=>{
  const same=compare({...base,goal:'body_composition'});
  expect(same.rows.every(r=>r.status==='분량 유지')).toBeTruthy();
  expect(same.notes.join(' ')).toContain('같은 순서와 배분');
  const next=compare({...base,goal:'hypertrophy'},{...base,goal:'strength'});
  expect(next.rows[1].dose).toBe('2세트 × 6회 · 휴식 60초 → 2세트 × 10회 · 휴식 60초');
  expect(next.rows[1].reason).toContain('근비대 기본 10회');
});

test('회당 시간과 상한이 바뀌어도 실제 잘린 분량만 표시한다',()=>{
  const short=compare({...base,minutes:16});
  expect(short.rows[4].dose).toBe('17분 → 3분');
  expect(short.rows[4].reason).toContain('회당 시간');
  const cap=compare({...base,trainingProfile:{...profile,maxAerobicMinutes:9,maxResistanceSets:1}});
  expect(cap.rows[4].reason).toContain('상한 9분');
  expect(cap.rows[4].reason).not.toContain('단축');
  expect(cap.rows[1].reason).toContain('세트 상한');
});

test('장비 부족과 날짜 한정 요청을 구분하고 같은 목적의 대체 운동도 새로 표시한다',()=>{
  const lost=compare(base,{...base,equipment:['맨몸','의자']});
  expect(lost.notes.join(' ')).toContain('의자 사용 조건 미충족');
  expect(lost.removed.join(' ')).toContain('의자');
  expect(lost.rows[1].status).toBe('추가');
  const prefer:Member={...base,exerciseChoices:[{cardId:'push-up',kind:'prefer',from:start,to:start}]};
  expect(compare(prefer).notes.join(' ')).toContain('선호 / 현재 포함');
  expect(compare(prefer,base,1).notes.join(' ')).not.toContain('선호');
});

test('기록에서 제한한 세트·반복·휴식과 직접 선택한 시작량을 구분하고 원문을 숨긴다',()=>{
  const observed={sets:1,reps:4,restSeconds:100};
  const record={observed,cardId:'squat',source:'내부 원문',performedOn:start,start:null,equipmentKey:doseOptions(base,'squat')[0].key};
  const old={...base,trainingProfile:profile};
  const next={...old,trainingProfile:{...profile,resistanceRecords:[record]}};
  const result=compare(next,old);
  expect(result.rows[1].reason).toContain('수행 기록에 맞춰 조정');
  expect(result.rows[1].dose).toContain('→ 1세트 × 4회 · 휴식 100초');
  expect(changedInputs(old,next)).toEqual(['수행 기록·시작량 변경']);
  expect(JSON.stringify(result)).not.toContain(record.source);
  const agreed={...profile,resistanceRecords:[{...record,start:observed}]};
  expect(compare({...old,trainingProfile:agreed}).rows[1].reason).toContain('합의한 시작량');
  expect(compare({...next,information:{...fact,value:'실내',status:'unknown'}}).rows[1].reason).not.toContain(start);
});

test('보관용과 기한이 지난 기록의 분량을 확인한 것으로 설명하지 않는다',()=>{
  const record={observed:{sets:1,reps:4,restSeconds:100},cardId:'squat',source:'합성 자료',
    performedOn:'2026-09-06',start:null,equipmentKey:doseOptions(base,'squat')[0].key};
  for(const historyOnly of [true,false]){
    const {rows}=compare({...base,trainingProfile:{...profile,resistanceRecords:[{...record,historyOnly}]}});
    expect(rows[1].reason).toContain(historyOnly?'보관용 기록 미적용':'기록 분량 미적용');
    expect(rows[1].reason).not.toContain('100초');
  }
});

test('선호로 바뀐 유산소 종목에는 기존 수행 확인을 승계하지 않는다',()=>{
  const result=compare({...base,goal:'body_composition',equipment:['맨몸','자전거'],
    trainingProfile:{...profile,aerobicCardId:'walk'},exerciseChoices:[{kind:'prefer',cardId:'cycle',from:'',to:''}]});
  expect(result.notes.join(' ')).toMatch(/수행 확인은 걷기 · .*자전거 수행 여부를 다시 확인/);
  expect(result.rows.find(r=>r.exercise.cardId==='cycle')?.reason).not.toContain('수행 확인');
});
