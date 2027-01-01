import { expect, test, type Page } from '@playwright/test';
import { stock } from '../src/studio/inventory';
import { blankMember, generatePlan, makeExercise, proposeAlternatives, type AlternativeRequest } from '../src/studio/model';
import { priorityFacts, priorityAnswer, priorityWarning } from '../src/studio/priorityAnswers';

const today='2027-01-04';
function example(){
  const member={...blankMember(),age:43,minutes:20,daysPerWeek:2,equipment:['맨몸']};
  const plan=generatePlan(member,today,2);
  const session=plan.sessions[0];
  const find=(change:Partial<AlternativeRequest>={})=>proposeAlternatives(member,plan,{
    scope:'session',objective:'shorten_session',sessionId:session.id,reason:'비공개 이유',goal:'비공개 희망',...change});
  const options=find({targetMinutes:17});
  expect(options).toHaveLength(2);
  return {member,plan,session,options,find};
}

test('세트·유산소·소요 시간의 실제 차이로 선택하고 순서와 공동 우선 조건을 보존한다',()=>{
  const {member,plan,options}=example();
  const saved=structuredClone({member,plan,options});
  const facts=priorityFacts(plan,options,member);
  expect(priorityAnswer(facts,'세트 수 우선',['aerobic']).matches).toEqual([0]);
  const second=priorityAnswer(facts,'유산소 시간 우선');
  expect(second.matches).toEqual([1]);
  expect(second.lines[0].text).toContain('2분 54초');
  expect(second.lines.at(-1)?.text).toContain('저항운동 3세트');
  expect(priorityAnswer(facts,'왜요?',['sets'],second.focus).matches).toEqual([1]);
  expect(priorityAnswer(facts,'가장 짧은 회차').matches).toEqual([1]);
  expect(priorityAnswer(facts,'세트와 유산소 둘 다 우선').matches).toEqual([]);
  expect(priorityAnswer(facts,'유산소와 전체 시간 우선').matches).toEqual([1]);
  expect(priorityAnswer(facts,'금방 마치는 쪽은?',['shortest']).matches).toEqual([1]);
  const reversed=priorityFacts(plan,[...options].reverse(),member);
  expect(priorityAnswer(reversed,'유산소를 많이 남기고 싶어').matches).toEqual([0]);
  expect(JSON.stringify(facts)).not.toContain('비공개');
  expect({member,plan,options}).toEqual(saved);
});

test('부정·정정·보류·다른 기준을 임의로 해석하지 않고 동점에서 번호를 임의로 고르지 않는다',()=>{
  const {member,plan,options}=example();
  const facts=priorityFacts(plan,options,member);
  for(const q of ['세트 말고 유산소','세트를 줄이고 싶어요','세트가 아니라 유산소','뭐가 좋아요?','강도가 낮은 운동','유산소 시간이 가장 짧은 것',
    '세트를 가장 많이 줄인 대안은?','유산소 시간이 제일 짧은 후보','유산소 없이','세트는 안 중요해','세트 수가 우선은 아냐',
    '여섯 세트 이상을 유지해야 해요','여섯 세트를 남길래','가장 긴 회차',
    '세트 수는 적을수록 좋아','유산소 시간이 적을수록 좋아','세트가 가장 적어야 해요','세트는 여섯 개로'])
    expect(priorityAnswer(facts,q,['sets']).matches,q).toEqual([]);
  for(const q of ['무릎이 아픈데 가능해요?','2번으로 적용해 줘','월요일은 어때요?','이름은 김철수','10분 이내'])
    expect(priorityWarning(q),q).toBeTruthy();
  const tie=priorityFacts(plan,[options[0],options[0]],member);
  expect(priorityAnswer(tie,'세트 수 우선').matches).toEqual([0,1]);
  options[1].plan.sessions[0].exercises.find(e=>e.cardId==='walk')!.minutes=null;
  expect(priorityAnswer(priorityFacts(plan,options,member),'세트 수 우선').matches).toEqual([]);
});

test('유지 필수와 가능한 한 많이 남기기를 구분한다',()=>{
  const {member,plan,find}=example();
  const facts=priorityFacts(plan,find({targetMinutes:17,minAerobicMinutes:5}),member);
  expect(facts.rows.map(row=>row.score.sets)).toEqual([3,5]);
  for(const q of ['최대한 세트를 남기고 싶어요','세트 수를 최대한 유지하고 싶어','세트를 최대한 많이 유지하고 싶어','세트는 가능한 한 유지'])
    expect(priorityAnswer(facts,q).matches,q).toEqual([1]);
  for(const q of ['세트 수를 그대로 유지하는 후보는?','세트 수 유지가 필수야','세트 수는 최대한 유지하되 전부 유지가 필수야']){
    const answer=priorityAnswer(facts,q,['sets']);
    expect(answer.matches,q).toEqual([]);
    expect(answer.lines[0].text).toContain('맞는 후보가 없어요');
    expect(priorityAnswer(facts,'왜요?',[],answer.focus).matches).toEqual([]);
  }
  expect(priorityAnswer(facts,'유산소 시간은 그대로 유지해야 해요').matches).toEqual([0]);
});

test('주간 날짜 이동은 절댓값의 합으로 계산하고 교체는 미확인 실행량으로 순위를 정하지 않는다',()=>{
  const {member,plan,session,find}=example();
  member.availableWeekdays=[1,2,3,4,5,6,7];
  const week=find({scope:'week',objective:'reschedule_week',week:0});
  expect(week.length).toBeGreaterThan(1);
  const schedules=priorityFacts(plan,week,member);
  expect(priorityAnswer(schedules,'이동 일수 합 최소').matches).toEqual([0]);
  expect(priorityAnswer(schedules,'옮길 회차 수 최소').matches).toHaveLength(week.length);
  for(const q of ['이동 일수가 제일 긴 후보','이동 일수가 가장 많은 것','회차 수를 많이 옮기고 싶어요'])
    expect(priorityAnswer(schedules,q,['distance']).matches,q).toEqual([]);
  expect(schedules.rows[0].text).toContain('합계 2일');
  member.equipment.push('의자','덤벨');
  const exerciseId=session.exercises.find(e=>e.cardId==='squat')!.id;
  const swaps=find({scope:'exercise',objective:'replace_exercise',exerciseId});
  expect(swaps.length).toBeGreaterThan(1);
  const gear=priorityFacts(plan,swaps,member);
  expect(gear.prompts).toContain('의자 우선');
  expect(priorityAnswer(gear,'의자 우선',['bodyweight']).matches).toEqual([0]);
  expect(priorityAnswer(gear,'덤벨 우선').matches).toEqual([1]);
  expect(priorityAnswer(gear,'같은 장비 우선').matches).toEqual([]);
  expect(priorityAnswer(gear,'맨몸 운동 우선').lines[0].text).toContain('맞는 후보가 없어요');
  expect(priorityAnswer(gear,'가장 짧은 회차').matches).toEqual([]);
});

test('장비 이름이 겹쳐도 해당 교체 후보 하나로 이동한다',()=>{
  const {member,plan,find}=example();
  const e=makeExercise('machine-chest-press');
  plan.sessions=[{id:'one',date:plan.startDate,title:'집',exercises:[e]}];
  member.inventory={weekly:[],places:[{id:'home',name:'집',complete:true,items:[
    {...stock('의자'),count:1},{...stock('평밴드',{flatGrade:'A'}),count:1}]}]};
  const swaps=find({scope:'exercise',sessionId:'one',objective:'replace_exercise',exerciseId:e.id});
  const facts=priorityFacts(plan,swaps,member);
  expect(facts.prompts).toContain('평밴드 우선');
  expect(priorityAnswer(facts,'평밴드 우선').matches).toEqual([1]);
  expect(priorityAnswer(facts,'밴드 우선').matches).toEqual([]);
});

async function open(page:Page){
  const click=(name:string)=>page.getByRole('button',{name,exact:true}).click();
  const field=(name:string)=>page.getByLabel(name,{exact:true});
  await page.clock.setFixedTime(new Date(today+'T02:00:00Z'));
  await page.goto('/?studio=1');
  await click('새 운동계획 만들기');
  await field('실제 나이').fill('43');
  for(const item of ['2회','20분','출퇴근 걷기','운동 처음','집','맨몸','기본 정보와 운동 여건 확인','현재 불편한 증상 없음 확인','운동 제한 없음 확인'])await click(item);
  if(await page.getByRole('button',{name:'계획 준비',exact:true}).isVisible())await click('계획 준비');
  await field('계획 기간 (주)').fill('1');
  await click('운동계획 초안 만들기');
  await page.locator('.plan-reasons summary').first().click();
  await field('운동계획 질문').fill('오늘은 17분밖에 없어요');
  await click('묻기');
  await click('대안 비교 열기');
  await click('내 조건에 맞는 후보 묻기');
  const chat=page.locator('.priority-chat');
  const log=chat.getByRole('log');
  const input=field('우선순위 질문');
  const send=async(q:string)=>{await input.fill(q);await click('비교 질문 보내기');};
  return {click,field,chat,log,input,send,target:field('단축 후 목표 시간 (분 이하)')};
}

test('후보 이동은 적용하지 않으며 재비교나 조건 수정 뒤에는 이전 답을 사용하지 않는다',async({page})=>{
  const {click,field,chat,log,target}=await open(page);
  const walk=page.getByLabel(/^\d+번 걷기 시간 \(분\)$/);
  await click('세트 수 우선');
  await expect(log).toContainText('후보 1입니다');
  await click('후보 1 보기');
  await expect(page.locator('#choice-0')).toBeFocused();
  await click('유산소 시간 우선');
  await expect(chat.getByText('후보 1 보기')).toHaveCount(0);
  await click('후보 2 보기');
  await expect(page.locator('#choice-1')).toBeFocused();
  await expect(walk).toHaveValue('7');
  await expect(target).toHaveValue('17');
  await click('원하는 대안이 없나요?');
  await expect(log).toHaveCount(0);
  await click('내 조건에 맞는 후보 묻기');
  await expect(log).not.toContainText('후보 1입니다');
  await click('가장 짧은 회차');
  await expect(log).toContainText('15분 42초');
  await target.fill('15');
  await click('대안 찾기');
  await expect(page.locator('.alternative-card')).toHaveCount(1);
  await expect(chat).toHaveCount(0);
  await expect(field('단축할 때 유지할 분량')).toHaveValue('');
});

test('현재 질문만 보내고 위조된 후보·취소·늦은 응답을 차단한다',async({page})=>{
  const sent:string[]=[];
  let release!:()=>void;
  const gate=new Promise<void>(resolve=>release=resolve);
  await page.route('**/consultation/priority-topics',async route=>{
    sent.push(route.request().postData()!);
    const json=sent.length===1?{model:'mock',topics:['sets'],text:'후보 조작'}:{model:'mock',topics:['shortest']};
    if(sent.length>2)await gate;
    await route.fulfill({json}).catch(()=>{});
  });
  const {chat,log,click,input,send,target}=await open(page);
  await chat.getByRole('checkbox').check();
  await send('무릎이 아픈데 해도 돼?');
  await expect(chat.getByRole('status')).toContainText('전문가');
  await send('2번으로 적용해 줘');
  await send('세트 수가 중요해요');
  expect(sent).toEqual([]);
  const q='금방 마치는 쪽은?';
  await send(q);
  await expect(log).toContainText('AI 응답 없음');
  await expect(log).not.toContainText('후보 조작');
  await expect(input).toHaveValue(q);
  await click('비교 질문 보내기');
  await expect(chat.getByText('후보 2 보기')).toBeVisible();
  await send(q);
  await expect.poll(()=>sent.length).toBe(3);
  await click('질문 취소');
  await expect(input).toHaveValue(q);
  await click('비교 질문 보내기');
  await expect.poll(()=>sent.length).toBe(4);
  await target.fill('18');
  release();
  await click('내 조건에 맞는 후보 묻기');
  await expect(log).not.toContainText(q);
  await expect(chat.getByRole('checkbox')).not.toBeChecked();
  expect(sent).toEqual([q,q,q,q]);
});
