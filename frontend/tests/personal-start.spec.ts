import {isoWeekday,weekdayNames} from '../src/studio/weekdays';
import {sessionMinutes} from '../src/studio/plan/timing';
import {explainPlan} from '../src/studio/planReasons';
import {firstWeekReasons} from '../src/studio/personal/firstWeekReasons';
import {test,expect} from '@playwright/test';
import {initial,choose,type Session} from '../src/studio/bodyChat/session';
import {nextField} from '../src/studio/bodyChat/interview';
import {weekMember} from '../src/studio/personal/planBridge';
import {startingApproach,startingWeek} from '../src/studio/personal/startingWeek';
import {reviewPlan} from '../src/studio/plan/review';
import {generatePlan} from '../src/studio/plan/generate';
import {seoulDate} from '../src/studio/dates';
import type {Plan} from '../src/studio/plan/types';

const day=seoulDate();
const core={goal:'체력 키우기',place:'집',frequency:'주 2회',weekdays:'월·금',equipment:'장비 없음',minutes:'45분'};
function draft(answers:Session['answers']){
  let s:Session={...initial,phase:'exercise'};
  for(let i=0;i<8;i++){
    const field=nextField(s)!;
    s=choose(s,field,answers[field]!);
  }
  const member=weekMember(s,43,day);
  const plan=startingWeek(member,s.answers,day);
  expect(reviewPlan(member,plan).findings.filter(f=>f.blocking)).toEqual([]);
  return {member,plan};
}
const work=(p:Plan)=>p.sessions.map(s=>s.exercises.map(({name,sets,reps,minutes,restSeconds,intensity,load})=>
  ({name,sets,reps,minutes,restSeconds,intensity,load})));

test('활동·경험만 다른 48쌍에서 초보자의 근력 세트를 줄이고 다른 운동으로 채우지 않는다',()=>{
  for(const goal of ['체력 키우기','근력 키우기','체지방 관리'])for(const minutes of ['20분','30분','45분','60분'])
    for(const equipment of ['장비 없음','덤벨'])for(const [frequency,weekdays] of [['주 2회','월·금'],['주 3회','월·수·금']]){
      const common={...core,goal,minutes,equipment,frequency,weekdays};
      const a=draft({...common,activity:'생활 속 걷기',experience:'운동 처음'});
      const b=draft({...common,activity:'규칙적인 운동',experience:'맨몸 운동 경험'});
      expect(work(a.plan)).not.toEqual(work(b.plan));
      expect(work(b.plan)).toEqual(work(generatePlan(b.member,day,1)));
      const before=generatePlan(a.member,day,1);
      for(const row of before.sessions)for(const ex of row.exercises)if(ex.kind==='resistance')ex.sets=1;
      expect(work(a.plan)).toEqual(work(before));
    }
});

test('저활동과 경험 없음은 각각 반영하며 과거나 부정은 단정하지 않는다',()=>{
  const a=draft({...core,activity:'거의 하지 않아요',experience:'맨몸 운동 경험'});
  for(const row of a.plan.sessions){
    expect(row.exercises.find(ex=>ex.kind==='aerobic')?.minutes).toBe(10);
    expect(row.exercises.find(ex=>ex.kind==='resistance')?.sets).toBe(1);
  }
  for(const experience of ['처음이에요','운동 경험이 없어요','운동은 처음입니다','초보자예요'])
    expect(startingApproach({experience}).beginner,experience).toBe(true);
  for(const experience of ['운동 처음은 아니에요','예전에는 초보였어요','수영을 배웠어요'])
    expect(startingApproach({experience}).beginner,experience).toBe(false);
});

test('초보자에게 계획을 받기 전 이유를 보여 주고 실제 회차 분량에 반영한다',async({page})=>{
  const click=(name:string)=>page.getByRole('button',{name,exact:true}).click();
  await page.goto('/');
  for(const item of ['운동계획 상담 바로 시작','체력 키우기','거의 하지 않아요','집','45분','운동 처음','주 2회','월','금','요일 확인','장비 없음','내 계획 만들기'])await click(item);
  await expect(page.getByText(/평소 운동이 적다고/)).toContainText('10분 이내');
  await page.getByLabel('만 나이').fill('43');
  await page.getByLabel('둘 다 없어요').check();
  await click('일주일 계획 받기');
  const row=page.getByRole('region',{name:'선택한 회차'});
  await expect(row).toContainText('1세트 × 8회');
  await expect(row).not.toContainText('2세트');
  await expect(row).toContainText('걷기10분');
  await page.getByLabel('운동계획 질문').fill('운동 시간이 왜 이렇게 정해졌나요?');
  await click('묻기');
  const explanation=page.getByRole('log',{name:'운동계획 설명'});
  await expect(explanation).toContainText('10분');
  await expect(explanation).not.toContainText('20분');
});

test('같은 조건의 첫 주 두 회차에서 목표별 기본 반복과 공통 구성의 이유를 대조한다',()=>{
  const answers={...core,activity:'생활 속 걷기',experience:'운동 처음',minutes:'20분'};
  const baseline=draft(answers).plan;
  for(const [goal,reps,total] of [['체력 키우기',8,15.7],['체지방 관리',8,15.7],['근력 키우기',6,7.9],['근비대',10,8.5]] as const){
    const {member,plan}=draft({...answers,goal});
    const mixed=reps===8;
    if(mixed)expect(work(plan)).toEqual(work(baseline));
    expect(plan.sessions).toHaveLength(2);
    for(const [i,session] of plan.sessions.entries()){
      expect(session.exercises.map(e=>e.cardId)).toEqual(['warm-up',i?'bridge':'squat','wall-push','bird-dog',...(mixed?['walk']:[]),'cool-down']);
      expect(sessionMinutes(session)).toBe(total);
      const context={member,plan,session,original:true,intro:startingApproach(answers)};
      const before=structuredClone(plan);
      const reasons=firstWeekReasons(context)!;
      expect(reasons.goal).toContain(mixed?'체지방 관리':'유산소 운동은 따로');
      expect(reasons.order).toContain(i?'엉덩관절 펴기':'하체 밀기');
      expect(reasons.volume).toContain('세트당 '+reps+'회');
      expect(explainPlan(context,'왜 1세트인가요?').join(' ')).toContain('운동이 처음');
      expect(explainPlan(context,'목표가 어떻게 반영됐나요?').join(' ')).toContain(reasons.goal);
      expect(firstWeekReasons({...context,original:false})).toBeUndefined();
      expect(plan).toEqual(before);
      for(const e of session.exercises.filter(e=>e.kind==='resistance')){
        expect(e).toMatchObject({sets:1,reps,restSeconds:60});
        expect(e.intensity).toContain('0~10 중 4~6');
      }
    }
  }
});

test('경험·활동·시간·장비를 하나씩 바꾸고 현재 회차에 해당하는 근거만 표시한다',()=>{
  function reason(delta:Session['answers'],index=0){
    const answers={...core,activity:'생활 속 걷기',experience:'운동 처음',minutes:'20분',...delta};
    const {member,plan}=draft(answers);
    const session=plan.sessions[index];
    return firstWeekReasons({member,plan,session,original:true,intro:startingApproach(answers)})!;
  }
  expect(reason({experience:'맨몸 운동 경험'}).volume).toContain('2세트');
  expect(reason({activity:'규칙적인 운동'}).volume).toContain('1세트');
  expect(reason({activity:'거의 하지 않아요'}).volume).toContain('10분 이내');
  expect(reason({activity:'거의 하지 않아요'}).time).toContain('걷기 7분');
  expect(reason({minutes:'45분',activity:'거의 하지 않아요'}).time).toContain('걷기 10분');
  expect(reason({minutes:'10분'}).time).toContain('걷기 1분');
  expect(reason({minutes:'30분'}).time).toContain('걷기 17분');
  expect(reason({equipment:'덤벨'}).order).toContain('상체 당기기');
  expect(reason({equipment:'밴드'}).equipment).toContain('저항과 고정 방법');
  expect(reason({equipment:'의자'},1).equipment).not.toContain('의자');
  expect(reason({equipment:'고정식 자전거'},1).time).toContain('고정식 자전거 7분');
});

test('초보라는 답을 처음으로 바꾸지 않고 없는 운동이나 주당 횟수에 근력 분량을 붙이지 않는다',()=>{
  const answers={...core,activity:'생활 속 걷기',experience:'운동 초보예요',minutes:'20분'};
  const {member,plan}=draft(answers);
  const context={member,plan,session:plan.sessions[0],original:true,intro:startingApproach(answers)};
  const ask=(q:string)=>explainPlan(context,q).join(' ');
  expect(ask('왜 1세트인가요?')).toContain('운동 초보라고');
  expect(ask('왜 1세트인가요?')).not.toContain('처음');
  for(const q of ['덤벨 로우는 왜 1세트인가요?', '힙 브리지가 왜 8회예요?', '자전거는 왜 1세트예요?']){
    expect(ask(q).match(/해당 운동을 확인할 수 없어요/g)).toHaveLength(1);
    expect(ask(q)).not.toMatch(/세트|시작값/);
  }
  expect(ask('걷기는 왜 1세트인가요?')).toContain('걷기 7분');
  expect(ask('주 2회인 이유는?')).not.toMatch(/세트|휴식/);
  const second=weekdayNames[isoWeekday(plan.sessions[1].date)-1];
  expect(ask(second+'요일 힙 브리지는 왜 1세트인가요?')).toContain('운동 초보');
});

test('첫 주 설명과 단축안이 선택한 회차와 함께 바뀌고 적용 후에 초기 이유를 남기지 않는다',async({page})=>{
  const click=(name:string|RegExp)=>page.getByRole('button',{name,exact:typeof name==='string'}).click();
  await page.goto('/');
  for(const item of ['운동계획 상담 바로 시작','체지방 관리','생활 속 걷기','집','20분','운동 처음','주 2회','월','금','요일 확인','장비 없음','내 계획 만들기'])await click(item);
  await page.getByLabel('만 나이').fill('43');
  await page.getByLabel('둘 다 없어요').check();
  await click('일주일 계획 받기');
  const day=page.getByRole('region',{name:'선택한 회차'});
  const why=day.getByText('이렇게 구성한 이유');
  await why.click();
  await expect(day.getByText(/감량 목표만으로/)).toBeVisible();
  await click(/2회차 ·/);
  await why.click();
  await expect(day.getByText(/엉덩관절 펴기/)).toBeVisible();
  const ask=async(q:string)=>{
    await page.getByLabel('운동계획 질문').fill(q);
    await click('묻기');
  };
  const log=page.getByRole('log',{name:'운동계획 설명'});
  await ask('왜 1세트인가요?');
  await expect(log).toContainText('운동이 처음');
  await ask('10분으로 줄여 줘');
  await click('대안 비교 열기');
  await expect(page.getByRole('region',{name:'대안 비교'})).toContainText('15분 42초 → 10분 · 걷기 7분 → 1분 18초');
  await expect(day).toContainText('예상 15분 42초');
  await click('대안 1 적용');
  await expect(why).toHaveCount(0);
  await expect(day).toContainText('걷기1분 18초');
  await ask('운동 시간과 세트는요?');
  await expect(log).toContainText('1분 18초');
  await expect(log).not.toContainText('운동이 처음');
  await click(/1회차 ·/);
  await expect(day).toContainText('예상 15분 42초');
  await click('변경 되돌리기');
  await click(/2회차 ·/);
  await expect(why).toBeVisible();
  await expect(day).toContainText('걷기7분');
});
