import {test,expect,type Page} from '@playwright/test';
import {personalGoal} from '../src/studio/bodyChat/goal';
import {initial,prepare,reply,resolve,choose,type Session} from '../src/studio/bodyChat/session';
import {nextField} from '../src/studio/bodyChat/interview';
import {weekMember} from '../src/studio/personal/planBridge';
import {blockedTurn} from '../src/studio/personal/planLimits';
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
    body_composition:['체지방 관리','체지방을 줄이고 싶어요','살을 빼고 싶어요','체중을 줄이고 싶어요','체지방을 빼고 싶어요',
      '살을 좀 빼고 싶어요','살 좀 빼고 싶습니다','체지방을 조금 빼고 싶어요','운동 목표는 살을 좀 빼고 싶어요'],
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

test('감량 원문을 재검사해도 직접 고른 목표와 다른 답변을 유지한다',()=>{
  const day=seoulDate();
  for(const q of ['살을 좀 빼고 싶어요','살을 좀 빼고 싶어요, 평소에는 걷기 운동을 해요']){
    const proposed=send(active,q);
    expect(proposed.pending?.goal).toBe('살을 좀 빼고 싶어요');
    expect(()=>weekMember(proposed,43,day)).toThrow('먼저 확인');
    const rejected=resolve(proposed,false);
    for(const [label,goal] of [['체지방 관리','body_composition'],['근력 키우기','strength']]){
      const selected=choose(rejected,'goal',label);
      expect(weekMember(selected,43,day).goal).toBe(goal);
      expect(selected.answers).toEqual({...active.answers,goal:label});
      expect(selected.turns.at(-1)?.question).toBe(q);
    }
  }
});

test('감량과 함께 적은 평소 여건과 명시적인 동작 유지 요청은 제외로 읽지 않는다',()=>{
  for(const goal of ['살을 빼고 싶어요','살을 좀 빼고 싶어요']){
    for(const context of ['집에서','퇴근 후','저녁에 가능해요','운동 초보예요','평소에 30분씩 걸어요',
      '마무리 운동도 넣어주세요','주말에는 할 수 있을 것 같아요','안녕하세요','월, 금','생활 속 걷기','집에서 20분 가능해요. 아침에 가능해요','스쿼트는 빼지 마세요','직장이 멀어서 자주 못하고 있어요',
      '평소에는 걸어요. 수영을 배웠어요. 집에서 20분 가능해요','운동 처음이에요. 주 2회. 장비 없음']){
      const q=goal+'. '+context;
      expect(blockedTurn(q,active.answers),q).toBe(false);
    }
  }
});

test('감량 목표를 확인해도 동작 제외와 증상·제한은 상담 원문에서 다시 검사한다',()=>{
  const selected=choose(active,'goal','체지방 관리');
  for(const q of ['스쿼트는 좀 빼고 싶어요','살을 좀 빼고 싶어요. 스쿼트는 빼고 싶어요',
    '걷기는 빼주세요, 살을 좀 빼고 싶어요','살을 좀 빼고 싶고 런지는 제외해 주세요',
    '살을 좀 빼고 싶어요. 버피는 빼야 해요','살을 좀 빼고 싶어요, 런지는 뺄래요',
    '살을 좀 빼고 싶어요. 아직 못 걸어요','살을 좀 빼고 싶어요. 스쿼트는 지워주세요',
    '살을 좀 빼고 싶어요. 스쿼트가 부담돼요','살을 좀 빼고 싶어요. 걷는 건 곤란해요',
    '살을 좀 빼고 싶어요. 걷고 나면 다리가 아려요','살을 좀 빼고 싶어요. 걷기 힘듭니다',
    '살을 좀 빼고 싶어요. 스쿼트는 어려워요','살을 좀 빼고 싶어요. 스쿼트를 할 수가 없어요',
    '살을 좀 빼고 싶어요. 스쿼트는 원치 않아요','아직 걸을 수가 없어요. 체중을 조금 줄이고 싶어요',
    '살을 좀 빼고 싶어요. 버피는 안 넣어주세요','살을 좀 빼고 싶어요. 점프는 패스해 주세요',
    '살을 좀 빼고 싶어요. 운동이 가능한지 아직 미확인입니다','살을 좀 빼고 싶어요. 스쿼트 할 수 있는지 모르겠어요',
    '살을 좀 빼고 싶어요. 버피는 안 할래요','살을 좀 빼고 싶어요. 점프는 싫어요',
    '살을 좀 빼고 싶어요. 운동을 멈추라고 했어요','살을 좀 빼고 싶어요. 스쿼트는 빼요',
    '살을 좀 빼고 싶어요. 걷기는 하지 않을래요','살을 좀 빼고 싶어요. 정정할게요. 점프는 빼주세요',
    '살을 좀 빼고 싶어요. 운동 중 어지러워요','살을 좀 빼고 싶어요. 예전에 통증이 있었어요',
    '살을 좀 빼고 싶어요. 통증은 없지만 점프는 금지예요','살을 좀 빼고 싶어요. 걷기는 괜찮지만 걷기 금지예요',
    '살을 좀 빼고 싶어요. 운동 제한이 있는지 모르겠어요','살을 좀 빼고 싶어요. 10분까지만 가능해요']){
    expect(blockedTurn(q,{}),q).toBe(true);
    const turn={topic:'exercise' as const,method:'기본 안내',question:q,answer:''};
    expect(()=>weekMember({...selected,turns:[turn]},43,seoulDate()),q).toThrow('제한');
  }
  const held=send(selected,'살을 좀 빼고 싶어요. 무릎이 아파요');
  expect(held.phase).toBe('held');
  expect(held.answers).toEqual(selected.answers);
});

test('상충·과거·부정·측정값은 목표로 단정하지 않고 다른 여건을 유지한다',()=>{
  for(const q of ['체력을 키우고 싶지 않아요','체지방률이 22%예요','예전에는 근력을 키우고 싶었어요',
    '살을 좀 빼고 싶지 않아요','예전에는 살을 좀 빼고 싶었어요','살을 좀 빼고 싶은 게 아니라 근력 키우기예요',
    '살을 좀 빼고 싶고 근력도 키우고 싶어요','살을 좀 빼고 싶은지 모르겠어요','살을 좀 빼고 싶어요?',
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

for(const goal of ['살을 빼고 싶어요','살을 좀 빼고 싶어요'])test(goal+' · 기본 상담에서 확인한 감량 목표와 계획을 다시 연다',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  const click=(name:string)=>page.getByRole('button',{name,exact:true}).click();
  await page.goto('/');
  await click('운동계획 상담 바로 시작');
  await expect(page.getByLabel('이 기기의 AI로 설명과 다음 질문 고르기')).not.toBeChecked();
  const panel=page.getByRole('region',{name:'운동 상담 내용'});
  await panel.getByRole('textbox').fill(goal);
  await click('질문 보내기');
  await expect(panel).toContainText('계획에 반영할 목표 · 체지방 관리');
  for(const name of ['맞아요','생활 속 걷기','집','20분','운동 처음','주 2회','월','금','요일 확인','장비 없음','내 계획 만들기'])await click(name);
  const plan=await saveAndReopen(page,goal,'체성분 관리 · 1주 2회');
  await expect(plan).toContainText('회당 최대 20분');
  await expect(panel).toContainText('목표 · '+goal);
});

for(const [q,held] of [
  ['살을 좀 빼고 싶어요. 스쿼트 할 수 있는지 모르겠어요',true],
  ['살을 좀 빼고 싶어요. 운동 처음이에요. 주 2회. 장비 없음',false],
] as const)test('목표를 직접 선택해도 원문을 보존하고 다시 검사한다 · '+q,async({page})=>{
  const click=(name:string)=>page.getByRole('button',{name,exact:true}).click();
  await page.goto('/');
  await click('운동계획 상담 바로 시작');
  await page.getByLabel('운동 상담 답변').fill(q);
  await click('질문 보내기');
  await expect(page.getByLabel('운동 상담 답변')).toHaveValue(q);
  await click('체지방 관리');
  await expect(page.getByRole('log')).toContainText(q);
  for(const name of ['생활 속 걷기','집','20분','운동 처음','주 2회','월','금','요일 확인','장비 없음','내 계획 만들기'])await click(name);
  await page.getByLabel('만 나이').fill('43');
  await page.getByLabel('둘 다 없어요').check();
  await click('일주일 계획 받기');
  const plan=page.getByRole('dialog',{name:'내 운동계획'});
  await expect(plan).toContainText(held?'보류나 제한 단서':'체성분 관리 · 1주 2회');
  await expect(plan.getByRole('button',{name:'계획 저장'})).toHaveCount(held?0:1);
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
  await saveAndReopen(page,'체력을 키우고 싶어요','체력 증진');
});

async function saveAndReopen(page:Page,original:string,title:string){
  const click=(name:string)=>page.getByRole('button',{name,exact:true}).click();
  await page.getByLabel('만 나이').fill('43');
  await page.getByLabel('둘 다 없어요').check();
  await click('일주일 계획 받기');
  const plan=page.getByRole('dialog',{name:'내 운동계획'});
  await expect(plan).toContainText(title);
  await click('계획 저장');
  const unlock=()=>page.getByLabel('개인 상담 비밀번호').fill('synthetic-goal-only');
  await unlock();await page.getByLabel('비밀번호 확인').fill('synthetic-goal-only');
  await click('이 브라우저에 저장');
  await expect(page.getByRole('button',{name:'저장됨'})).toBeVisible();
  await page.reload();await click('내 운동');await unlock();await click('기록 열기');
  await expect(page.getByText(original,{exact:false}).first()).toBeVisible();
  await click('계획 열기');
  await expect(plan).toContainText(title);
  return plan;
}
