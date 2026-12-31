import { expect, test } from '@playwright/test';
import { initial, type Session } from '../src/studio/bodyChat/session';
import { seoulDate } from '../src/studio/dates';
import { composePersonalPlan, personalSeed, type PersonalSeed } from '../src/studio/personal/planBridge';
import { isoWeekday } from '../src/studio/weekdays';

const today=seoulDate();
const checks={health:today,restrictions:today,current:today};
const answers={
  goal:'체력 키우기',activity:'생활 속 걷기',experience:'운동 처음',minutes:'20분',
  frequency:'주 2회',weekdays:'월·수·금',equipment:'장비 없음',
};
const example:Session={...initial,phase:'exercise',answers};
const create=(seed:PersonalSeed)=>composePersonalPlan(seed,{...seed.member,age:43},seed.goal,today,2,checks);

test('요일 후보 셋 중 주 2회만 배정하고 장비 없음과 미확인 상태를 구분한다',()=>{
  const seed=personalSeed(example,[],false);
  expect(seed.member).toMatchObject({daysPerWeek:2,availableWeekdays:[1,3,5],equipment:['맨몸']});
  const {plan}=create(seed);
  expect(plan.sessions).toHaveLength(4);
  const days=plan.sessions.map(session=>isoWeekday(session.date));
  expect(days.every(day=>[1,3,5].includes(day))).toBe(true);
  expect(new Set(days.slice(0,2)).size).toBe(2);
  const noGearInfo=personalSeed(example,['equipment'],false);
  expect(noGearInfo.member.equipment).toEqual([]);
  expect(()=>create(noGearInfo)).toThrow(/장비/);
});

test('공유한 항목만 사용하고 요일이나 횟수를 서로 유추하지 않는다',()=>{
  const daysOnly=personalSeed(example,['frequency'],false);
  expect(daysOnly.member.daysPerWeek).toBeNull();
  expect(daysOnly.member.availableWeekdays).toEqual([1,3,5]);
  expect(()=>create(daysOnly)).toThrow(/횟수/);
  const countOnly=personalSeed(example,['weekdays'],false);
  expect(countOnly.member.availableWeekdays).toBeNull();
  expect(create(countOnly).plan.sessions).toHaveLength(4);
  const hidden=personalSeed(example,['frequency','weekdays','equipment'],false);
  expect(JSON.stringify(hidden)).not.toMatch(/주 2회|월·수·금|장비 없음/);
});

test('횟수가 가능한 요일 수보다 많으면 임의 축소하지 않고 다시 확인한다',()=>{
  const seed=personalSeed({...example,answers:{...answers,weekdays:'월'}},[],false);
  expect(()=>create(seed)).toThrow(/요일/);
  expect(create({...seed,member:{...seed.member,daysPerWeek:1}}).plan.sessions).toHaveLength(2);
});

test('확실한 장비 종류만 반영하고 상세 규격·모호한 값은 추정하지 않는다',()=>{
  const seed=personalSeed({...example,answers:{...answers,equipment:'덤벨·밴드',weekdays:'요일 상관없음'}},[],false);
  expect(seed.member.equipment).toEqual(['덤벨','밴드']);
  expect(seed.member.tools).toBeUndefined();
  expect(seed.member.availableWeekdays).toBeNull();
  const unclear=personalSeed({...example,answers:{...answers,frequency:'주 2~3회',weekdays:'월 또는 수',equipment:'운동 시설'}},[],false);
  expect(unclear.member).toMatchObject({daysPerWeek:null,availableWeekdays:null,equipment:[]});
  const held={...example,answers:{...answers,equipment:'덤벨 운동 금지'}};
  expect(()=>personalSeed(held,['equipment'],false)).toThrow(/보류/);
});
