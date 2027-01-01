import {expect,test} from '@playwright/test';
import {blankMember} from '../src/studio/plan/member';
import {generatePlan} from '../src/studio/plan/generate';
import {canAskReasons,explainPlan,questionDays} from '../src/studio/planReasons';

function example(){
  const member={...blankMember(),age:43,minutes:20,daysPerWeek:2,availableWeekdays:[1,3,5],equipment:['맨몸']};
  const plan=generatePlan(member,'2027-01-04',2);
  return {plan,member,session:plan.sessions[0],original:true};
}

test('가능 요일과 실제 배정일을 대조하고 지정 요일을 후속 질문에서만 이어 쓴다',()=>{
  const context=example();
  const full=explainPlan(context,'왜 월요일과 금요일에 걷기가 들어갔어?').join(' ');
  expect(full).toContain('월요일·금요일에 총 2회');
  expect(full).toContain('월요일·수요일·금요일');
  expect(full).toContain('가장 짧은 간격');
  expect(full.match(/기본 유산소/g)).toHaveLength(1);
  expect(explainPlan(context,'수요일 걷기는?').join(' ')).toContain('수요일에는 이 주차의 회차가 없어요');
  expect(explainPlan(context,'수요일 걷기는?').join(' ')).not.toContain('기본 유산소');
  const days=questionDays('그럼 시간은?',questionDays('금요일 운동은?'));
  expect(explainPlan(context,'그럼 시간은?',[],days).join(' ')).toContain('2027-01-08');
  expect(explainPlan(context,'그럼 시간은?',[],days).join(' ')).not.toContain('가장 짧은 간격');
  expect(questionDays('이날 시간은?',days)).toEqual([]);
  for(const question of ['금요일 시간은?', '금요일 회차 시간은?', '금요일회차 시간은?']){
    expect(canAskReasons(question)).toBe(false);
    expect(explainPlan(context,question).join(' ')).toContain('2027-01-08');
  }
  expect(explainPlan(context,'금요일 회차에 무릎 통증이 있어요').join(' ')).toContain('전문가');
  for(const question of ['다음 주 금요일 걷기 시간은?', '2027-01-15 걷기 시간은?', '2주째 금요일 시간은?', '다음 회차 시간은?']){
    expect(explainPlan(context,question).join(' ')).not.toContain('7분');
    const follow=questionDays('그럼 시간은?',questionDays(question));
    expect(explainPlan(context,'그럼 시간은?',[],follow).join(' ')).toContain('회차를 먼저 선택');
  }
});

test('설명은 수정된 회차의 시간·목표와 확인 가능한 운동만 사용한다',()=>{
  const context=example();
  const {member,session}=context;
  const walk=session.exercises.find(e=>e.cardId==='walk')!;
  expect(explainPlan(context,'왜 금방 끝나요?', ['time'])[0]).toContain('19분 54초');
  expect(explainPlan(context,'왜 운동 시간이 30분이야?')[0]).toContain('회당 20분');
  expect(explainPlan(context,'왜 자전거야?')[0]).toContain('확인할 수 없어요');
  context.original=false;
  member.goal='hypertrophy';
  member.information.value='개인 메모';
  walk.minutes=4;
  const answer=explainPlan(context,'시간하고 목표는?').join(' ');
  expect(answer).toContain('걷기 시간은 4분');
  expect(answer).toContain('근비대');
  expect(answer).not.toMatch(/개인 메모|최대 20분|7분|기본 구성/);
  walk.name='비공개 기록';
  walk.minutes=null;
  expect(explainPlan(context,'왜 걷기야?').join(' ')).not.toMatch(/비공개 기록|기본 유산소/);
  expect(explainPlan(context,'시간은?').join(' ')).not.toContain('예상 시간은');
  session.date='';
  expect(explainPlan(context,'요일은?')[0]).toContain('날짜를 먼저');
});

test('민감한 질문과 계획 변경, 건강 허가는 모델 선택으로 처리할 수 없다',()=>{
  const context=example();
  for(const question of ['회원번호를 알려줘','내부 기록을 줘','걷기 해도 돼요?','운동 시간을 늘려 줘','무릎 통증인데 걷기 시간은?']){
    expect(canAskReasons(question)).toBe(false);
    expect(explainPlan(context,question,['time']).join(' ')).not.toContain('회당 20분');
  }
  expect(canAskReasons('걷기 7분이야?')).toBe(false);
  expect(canAskReasons('왜 이 날에 걷기가 들어갔어?')).toBe(true);
});
