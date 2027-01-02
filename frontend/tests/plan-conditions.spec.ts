import { expect, test } from '@playwright/test';
import { initial, type Session } from '../src/studio/bodyChat/session';
import { seoulDate } from '../src/studio/dates';
import { generatePlan } from '../src/studio/plan/generate';
import { weekMember, personalSeed } from '../src/studio/personal/planBridge';
import { isoWeekday } from '../src/studio/weekdays';

const today=seoulDate();
const answers={
  goal:'체력 키우기',place:'집',activity:'생활 속 걷기',experience:'운동 처음',minutes:'20분',
  frequency:'주 2회',weekdays:'월·수·금',equipment:'장비 없음',
};
const example:Session={...initial,phase:'exercise',answers};
const create=(session:Session)=>generatePlan(weekMember(session,43,today),today,1);

test('요일 후보 셋 중 주 2회만 배정하고 장비 없음과 미확인 상태를 구분한다',()=>{
  const seed=personalSeed(example);
  expect(seed.member).toMatchObject({daysPerWeek:2,availableWeekdays:[1,3,5],equipment:['맨몸']});
  const plan=create(example);
  expect(plan.sessions).toHaveLength(2);
  const days=plan.sessions.map(session=>isoWeekday(session.date));
  expect(days.every(day=>[1,3,5].includes(day))).toBe(true);
  expect(new Set(days.slice(0,2)).size).toBe(2);
});

test('확인하지 않은 장비, 요일과 횟수를 추측하지 않는다',()=>{
  for(const field of ['equipment','weekdays','frequency']){
    const partial={...answers};
    Reflect.deleteProperty(partial,field);
    expect(()=>create({...example,answers:partial})).toThrow(/운동 목표와 여건/);
  }
});

test('횟수가 가능한 요일 수보다 많으면 다시 확인한다',()=>{
  const changed={...answers,weekdays:'월'};
  expect(()=>create({...example,answers:changed})).toThrow(/요일/);
  expect(create({...example,answers:{...changed,frequency:'주 1회'}}).sessions).toHaveLength(1);
});

test('확실한 장비 종류만 반영하고 상세 규격·모호한 값은 추정하지 않는다',()=>{
  const seed=personalSeed({...example,answers:{...answers,equipment:'덤벨·밴드',weekdays:'요일 상관없음'}});
  expect(seed.member.equipment).toEqual(['덤벨','밴드']);
  expect(seed.member.tools).toBeUndefined();
  expect(seed.member.availableWeekdays).toBeNull();
  const unclear=personalSeed({...example,answers:{...answers,frequency:'주 2~3회',weekdays:'월 또는 수',equipment:'운동 시설'}});
  expect(unclear.member).toMatchObject({daysPerWeek:null,availableWeekdays:null,equipment:[]});
  const held={...example,answers:{...answers,equipment:'덤벨 운동 금지'}};
  expect(()=>personalSeed(held)).toThrow(/보류/);
});
