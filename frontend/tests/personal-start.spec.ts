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
