import { checkQuestionRecovery } from './chatComposer';
import {walkTime,setWalkTime} from './planTools';
import {expect,test,type Page} from '@playwright/test';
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

async function openChat(page:Page){
  const button=(name:string)=>page.getByRole('button',{name,exact:true});
  const click=(name:string)=>button(name).click();
  const field=(name:string)=>page.getByLabel(name,{exact:true});
  await page.clock.setFixedTime(new Date(today+'T02:00:00Z'));
  await page.goto('/?view=tools');
  await click('새 운동계획 만들기');
  await field('실제 나이').fill('43');
  for(const item of ['2회','20분','출퇴근 걷기','운동 처음','집','맨몸','기본 정보와 운동 여건 확인','현재 불편한 증상 없음 확인','운동 제한 없음 확인'])await click(item);
  if(await button('계획 준비').isVisible())await click('계획 준비');
  await field('계획 기간 (주)').fill('1');
  await click('운동계획 초안 만들기');
  const chat=page.locator('.plan-reasons');
  await chat.getByRole('checkbox').check();
  const input=field('운동계획 질문');
  const send=async(text:string)=>{await input.fill(text);await click('묻기');};
  const compare=button('대안 비교 열기');
  const panel=page.locator('.alternative-panel');
  const walk=walkTime(page);
  return {chat,button,click,field,send,compare,panel,walk,input};
}

test('선택 회차만 비교하고 적용 전 취소, 중복 요청, 직접 변경한 비교 조건, 적용과 되돌리기를 보호한다',async({page})=>{
  const sent:string[]=[];
  page.on('request',req=>{if(req.url().includes('/consultation/'))sent.push(req.url());});
  const {chat,click,field,send,compare,panel,walk}=await openChat(page);
  await click('운동 시간을 줄여 줘');
  await expect(chat).toContainText('몇 분 이내');
  await send('25분');
  await expect(chat).toContainText('목표 시간을 다시');
  await send('15분');
  await expect(compare).toBeEnabled();
  await expect(panel).toHaveCount(0);
  await click('요청 취소');
  await expect(compare).toHaveCount(0);
  await send('오늘은 15분밖에 없는데 운동을 줄여 줘');
  await expect(chat).toContainText('전체 15분 이내');
  await compare.click();
  await expect(panel.locator('.alternative-results')).toBeFocused();
  await expect(field('단축 후 목표 시간 (분 이하)')).toHaveValue('15');
  await expect(panel.locator('.alternative-card').first()).toBeVisible();
  await expect(panel).not.toContainText('밖에 없는데');
  await expect(walk).toHaveValue('7');
  await field('바꾸려는 이유').fill('직접 입력한 이유');
  await send('회차를 14분으로 줄여 줘');
  await expect(compare).toBeDisabled();
  await expect(field('바꾸려는 이유')).toHaveValue('직접 입력한 이유');
  await panel.getByRole('button',{name:'닫기',exact:true}).click();
  await expect(walk).toHaveValue('7');
  await compare.click();
  await expect(field('단축 후 목표 시간 (분 이하)')).toHaveValue('14');
  await panel.getByRole('button',{name:'적용하고 상담 계속'}).first().click();
  await expect(panel).toHaveCount(0);
  await expect(chat.locator('[role=log]')).toBeEmpty();
  await expect(walk).not.toHaveValue('7');
  await click('대안 적용 전으로 되돌리고 재검토');
  await expect(walk).toHaveValue('7');
  expect(sent).toEqual([]);
});

test('회차·판·날짜가 바뀌면 비교 요청을 버리고 건강 질문으로 이전 요청을 열 수 없다',async({page})=>{
  const {chat,click,send,compare,input,panel}=await openChat(page);
  await send('오늘 15분만 가능해요');
  await expect(compare).toBeVisible();
  await setWalkTime(page,'6');
  await expect(compare).toHaveCount(0);
  await send('오늘 15분만 가능해요');
  await send('무릎이 아픈데 10분으로 줄여줘');
  await expect(chat.getByRole('status')).toContainText('전문가');
  await expect(compare).toHaveCount(0);
  await expect(input).toHaveValue('무릎이 아픈데 10분으로 줄여줘');
  await send('오늘 15분만 가능해요');
  await page.clock.setFixedTime(new Date('2027-01-04T15:01:00Z'));
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await expect(compare).toHaveCount(0);
  await send('오늘 15분만 가능해요');
  await expect(chat.getByRole('status')).toContainText('회차를 먼저');
  await send('15분으로 줄여줘');
  await expect(compare).toBeVisible();
  await compare.click();
  await expect(panel.locator('.alternative-card').first()).toBeVisible();
  await panel.getByRole('button',{name:'닫기',exact:true}).click();
  await send('15분으로 줄여줘');
  await click('다음 회차');
  await expect(compare).toHaveCount(0);
});

test('운동 교체·유산소 연장·주간 일정과 후보 없는 단축 요청도 기존 비교에 연결한다',async({page})=>{
  const {field,send,compare,panel,walk}=await openChat(page);
  for(const [question,objective] of [['걷기를 바꿔줘','replace_exercise'],['유산소를 3분 늘려 줘','extend_aerobic'],
    ['이번 주 일정을 바꿔줘','reschedule_week'],['5분으로 줄여 줘','shorten_session']]){
    await send(question);
    await compare.click();
    await expect(field('자동 대안 기준')).toHaveValue(objective);
    if(objective==='replace_exercise')await expect(panel.locator('h3')).toContainText('걷기');
    if(objective==='extend_aerobic')await expect(field('최대 추가 유산소 시간 (분)')).toHaveValue('3');
    if(objective==='shorten_session')await expect(panel).toContainText('현재 조건에서 후보가 없습니다');
    await panel.getByRole('button',{name:'닫기',exact:true}).click();
    await expect(walk).toHaveValue('7');
  }
});

test('대화에서 연 비교는 자정을 넘기면 직접 수정한 조건을 남겨 두고 다시 확인한다',async({page})=>{
  const {field,send,compare,panel,walk,click}=await openChat(page);
  await send('오늘은 15분밖에 없어요');
  await compare.click();
  const reason=field('바꾸려는 이유');
  await reason.fill('직접 입력한 이유');
  const apply=panel.getByRole('button',{name:'적용하고 상담 계속'}).first();
  await expect(apply).toBeVisible();
  await page.clock.setFixedTime(new Date('2027-01-04T15:01:00Z'));
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await expect(panel).toContainText('날짜가 바뀌었어요');
  await expect(apply).toHaveCount(0);
  await expect(reason).toHaveValue('직접 입력한 이유');
  await expect(walk).toHaveValue('7');
  await click('날짜와 조건 확인 후 다시 비교');
  await expect(apply).toBeVisible();
  await expect(reason).toHaveValue('직접 입력한 이유');
});

test('대화로 바꾼 운동량은 확인 후 한 번만 적용하고 초안에서 되돌릴 수 있다',async({page})=>{
  const {send,click,input,chat}=await openChat(page);
  const preview=chat.getByRole('group',{name:'변경 미리보기'});
  await send('걷기 6분으로 바꿔 줘');
  await expect(preview).toContainText('7분 → 6분');
  await expect(preview).toContainText('18분 54초');
  await click('요청 취소');
  await expect(input).toHaveValue('걷기 6분으로 바꿔 줘');
  await expect(page.locator('.round-time')).toContainText('19분 54초');
  await click('묻기');
  await click('이대로 적용');
  await expect(page.locator('.round-time')).toContainText('18분 54초');
  await expect(preview).toHaveCount(0);
  await expect(input).toHaveValue('');
  await send('적용 후 뭐가 달라졌어?');
  await expect(chat.getByRole('log')).toContainText('걷기 · 7분 → 6분');
  const review=page.locator('#work-review');
  await review.getByRole('button',{name:'전체 계획 검토'}).click();
  await expect(review.getByText('직전 변경 내용 · '+today)).toBeVisible();
  await expect(review).toContainText('걷기 · 7분 → 6분');
  await click('직전 변경 취소 후 재검토');
  await expect(review).not.toContainText('직전 변경 내용');
  await expect(page.locator('.round-time')).toContainText('19분 54초');
  await send('스쿼트 1세트로 바꿔 줘');
  await expect(preview).toContainText('1세트');
  await click('다음 회차');
  await expect(preview).toHaveCount(0);
});

for(const width of [390,834,1366])test(width+'px · 묶음 요청을 확인하고 함께 적용·복구한다',async({page})=>{
  await page.setViewportSize({width,height:875});
  const sent:string[]=[];
  page.on('request',req=>{if(req.url().includes('/consultation/'))sent.push(req.url());});
  const {chat,click,input,send}=await openChat(page);
  const prompt=chat.getByRole('group',{name:'변경 내용 확인'});
  const preview=chat.getByRole('group',{name:'변경 미리보기'});
  const text='걷기는 줄이고 스쿼트는 1세트로 바꿔 줘';
  await send(text);
  await expect(prompt).toContainText('몇 분');
  await expect(prompt).toContainText('스쿼트');
  await send('2세트');
  await expect(chat.getByRole('status')).toContainText('유산소');
  await expect(input).toHaveValue('2세트');
  await expect(prompt).toContainText('몇 분');
  await send('6분');
  await expect(preview).toContainText('7분 → 6분');
  await expect(preview).toContainText('2세트 → 1세트');
  await click('요청 취소');
  await expect(input).toHaveValue(text);
  await send('걷기 5분, 스쿼트 1세트, 걷기 6분');
  await prompt.getByRole('button',{name:'6분',exact:true}).click();
  await expect(preview).toContainText('7분 → 6분');
  await click('이대로 적용');
  await expect(chat).toContainText('초안에 적용한 변경');
  await expect(chat).toContainText('2세트 → 1세트');
  await expect(page.locator('.round-time')).toContainText('17분 30초');
  await click('직전 변경 취소 후 재검토');
  await expect(page.locator('.round-time')).toContainText('19분 54초');
  await send(text);
  await click('다음 회차');
  await expect(prompt).toHaveCount(0);
  await expect(preview).toHaveCount(0);
  expect(sent).toEqual([]);
});

test('공백과 긴 질문을 잘라 보내지 않고 입력칸에서 바로 수정한다',async({page})=>{
  const {chat,input}=await openChat(page);
  await checkQuestionRecovery(chat,input,'묻기');
});
