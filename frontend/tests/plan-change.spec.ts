import {expect,test} from '@playwright/test';
import {blankMember} from '../src/studio/plan/member';
import {generatePlan} from '../src/studio/plan/generate';
import {planChange} from '../src/studio/planChange';

const today='2027-01-04';
function example(){
  const member={...blankMember(),age:43,minutes:20,daysPerWeek:2,availableWeekdays:[1,3,5],equipment:['맨몸']};
  const plan=generatePlan(member,today,2);
  return {plan,member,session:plan.sessions[0],original:true};
}

test('단축은 회차 전체의 명시한 목표만 옮기고 빠진 목표와 감량을 구별한다',()=>{
  const context=example();
  const saved=structuredClone(context);
  const parse=(text:string,pending=false)=>planChange(context,text,today,pending);
  const target={scope:'session',objective:'shorten_session',targetMinutes:15};
  for(const text of ['오늘은 15분밖에 없는데 운동을 줄여 줘','오늘은 15분밖에 없어요','오늘 15분만 가능해요','오늘은 15분밖에 없습니다','오늘 15분밖에 안 돼요',
    '운동 시간을 15분으로 줄여줘','월요일 회차를 15분으로 바꿔 주세요','이번 회차 15분 이내로 줄여줘'])
    expect(parse(text)?.change,text).toEqual(target);
  expect(parse('운동 시간을 줄여 줘')?.askMinutes).toBe(true);
  expect(parse('5분 줄여 줘')?.askMinutes).toBe(true);
  expect(parse('15분',true)?.change).toEqual(target);
  expect(parse('15분')).toBeUndefined();
  for(const q of ['15분 줄여줘','걷기를 15분으로 줄여줘','15분이 아니라 10분으로 줄여줘','어제 15분으로 줄여 줘',
      '10~15분으로 줄여 줘','1.5분으로 줄여 줘','운동을 0분으로 줄여 줘','15분으로 줄이지 말아 줘',
      '내일은 15분밖에 없어요','금요일 15분으로 줄여 줘','15분으로 줄이고 스쿼트는 바꿔줘',
      '20분으로 줄여 줘','운동 시간을 25분으로 바꿔줘','전화번호 010으로 15분 단축해 줘',
      '무릎 통증이 있는데 15분으로 줄여 줘','운동해도 돼? 15분으로 줄여 줘','확정해 줘'])
    expect(parse(q)?.change,q).toBeUndefined();
  for(const q of ['왜 운동 시간이 20분이야?','왜 운동 시간을 단축했어?','왜 운동 시간을 줄이는 거야?'])expect(parse(q)).toBeUndefined();
  expect(context).toEqual(saved);
  context.session.exercises[0].minutes=null;
  expect(parse('15분으로 줄여 줘')?.change).toBeUndefined();
});

test('공유된 초안에 있는 운동 하나와 추가 시간, 주간 이동을 구분한다',()=>{
  const context=example();
  const parse=(q:string)=>planChange(context,q,today)?.change;
  const walk=context.session.exercises.find(e=>e.cardId==='walk')!;
  expect(parse('걷기를 다른 운동으로 바꿔 줘')).toEqual({scope:'exercise',objective:'replace_exercise',exerciseId:walk.id});
  expect(parse('스쿼트 대신 다른 동작으로 교체해 주세요')?.scope).toBe('exercise');
  expect(parse('유산소 시간을 2분 더 늘려 줘')).toEqual({scope:'session',objective:'extend_aerobic',maxAddedAerobicMinutes:2});
  expect(parse('유산소를 0.5분 늘려 줘')).toEqual({scope:'session',objective:'extend_aerobic',maxAddedAerobicMinutes:0.5});
  expect(parse('이번 주 일정을 바꿔 줘')).toEqual({scope:'week',objective:'reschedule_week'});
  expect(planChange(context,'이번 주 일정을 바꿔 줘','2027-01-11')?.change).toBeUndefined();
  expect(planChange(context,'주간 일정을 바꿔 줘','2027-01-11')?.change?.scope).toBe('week');
  for(const q of ['유산소 2분으로 늘려 줘','다음 주 일정을 바꿔 줘','월요일을 화요일로 옮겨 줘','자전거를 바꿔 줘','걷기와 스쿼트를 바꿔 줘'])
    expect(parse(q),q).toBeUndefined();
  context.session.exercises.push({...walk,id:'second'});
  expect(parse('걷기를 바꿔 줘')).toBeUndefined();
  expect(parse('유산소 2분 더 늘려 줘')).toBeUndefined();
  context.plan.origin='manual';
  expect(parse('오늘은 15분밖에 없어요')).toBeUndefined();
});
