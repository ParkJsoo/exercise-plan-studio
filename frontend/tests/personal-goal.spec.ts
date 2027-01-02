import {test,expect} from '@playwright/test';
import {personalGoal} from '../src/studio/bodyChat/goal';
import {initial,prepare,reply,resolve,choose,type Session} from '../src/studio/bodyChat/session';
import {nextField} from '../src/studio/bodyChat/interview';
import {weekMember} from '../src/studio/personal/planBridge';
import {seoulDate} from '../src/studio/dates';
import {generatePlan} from '../src/studio/plan/generate';

const active:Session={...initial,phase:'exercise',answers:{activity:'생활 속 걷기',place:'집',minutes:'20분',
  experience:'운동 처음',frequency:'주 2회',weekdays:'월·금',equipment:'장비 없음'}};
const send=(s:Session,q:string)=>reply(s,prepare(s,q));

test('확인한 원문을 보존하고 같은 뜻의 선택지와 같은 계획 목표를 쓴다',()=>{
  const day=seoulDate();
  for(const [goal,examples] of Object.entries({
    fitness:['체력 키우기','체력을 키우고 싶어요','체력을 기르고 싶어요','체력 향상이 목표입니다'],
    strength:['근력','근력 키우기','근력을 키우고 싶어요','저는 근력을 늘리고 싶습니다'],
    body_composition:['체지방 관리','체지방을 줄이고 싶어요','살을 빼고 싶어요','체중을 줄이고 싶어요','체지방을 빼고 싶어요'],
    hypertrophy:['근비대','근육량을 늘리고 싶어요','근육을 키우고 싶어요'],
  })){
    for(const q of examples){
      const pending=send(active,q);
      expect(pending.pending?.goal,q).toBe(q);
      expect(active.answers.goal).toBeUndefined();
      expect(resolve(pending,false).answers.goal).toBeUndefined();
      const confirmed=resolve(pending,true);
      expect(confirmed.answers.goal).toBe(q);
      const member=weekMember(confirmed,43,day);
      expect(generatePlan(member,day,1).goal).toBe(goal);
    }
  }
});

test('상충·과거·부정·측정값은 목표로 단정하지 않고 다른 여건을 유지한다',()=>{
  for(const q of ['체력을 키우고 싶지 않아요','체지방률이 22%예요','예전에는 근력을 키우고 싶었어요',
    '체중을 늘리고 싶어요','근력이랑 체력을 키우고 싶어요','체력을 키울까요?','잘 모르겠어요']){
    expect(personalGoal(q)).toBeUndefined();
  }
  const restricted='살을 빼고 싶어요. 스쿼트는 빼고 싶어요';
  const limited=choose(active,'goal','체지방 관리');
  expect(()=>weekMember({...limited,turns:[{topic:'exercise',method:'기본 안내',question:restricted,answer:''}]},43,seoulDate())).toThrow('제한');
  const unclear=resolve(send(active,'근력이랑 체력을 키우고 싶어요'),true);
  expect(nextField(unclear)).toBe('goal');
  expect(choose(unclear,'goal','근력 키우기').answers).toEqual({...active.answers,goal:'근력 키우기'});
  expect(send(active,'근육을 키우고 싶어요. 운동 중 기절했어요').phase).toBe('held');
});

test('한 문단에서 확인한 답으로 계획을 받아 저장하고 다시 연다',async({page})=>{
  const click=(name:string)=>page.getByRole('button',{name,exact:true}).click();
  await page.goto('/');
  await click('운동계획 상담 바로 시작');
  const panel=page.getByRole('region',{name:'운동 상담 내용'});
  await panel.getByRole('textbox').fill('체력을 키우고 싶어요. 평소에는 걸어요. 수영을 배웠어요. 집에서 20분 가능해요.');
  await click('질문 보내기');
  await expect(panel).toContainText('계획에 반영할 목표 · 체력 키우기');
  for(const name of ['모두 맞아요','주 2회','월','금','요일 확인','장비 없음','내 계획 만들기'])await click(name);
  await page.getByLabel('만 나이').fill('43');
  await page.getByLabel('둘 다 없어요').check();
  await click('일주일 계획 받기');
  await click('계획 저장');
  const unlock=()=>page.getByLabel('개인 상담 비밀번호').fill('synthetic-goal-only');
  await unlock(); await page.getByLabel('비밀번호 확인').fill('synthetic-goal-only');
  await click('이 브라우저에 저장');
  await expect(page.getByRole('button',{name:'저장됨'})).toBeVisible();
  await page.reload();await click('내 운동');await unlock();await click('기록 열기');
  await expect(page.getByText('체력을 키우고 싶어요',{exact:false}).first()).toBeVisible();
  await click('계획 열기');
  await expect(page.getByRole('dialog',{name:'내 운동계획'})).toContainText('체력 증진');
});
