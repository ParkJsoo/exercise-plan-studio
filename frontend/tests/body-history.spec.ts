import { expect, test } from '@playwright/test';
import { assistanceRequest, followupHint, followupRequest } from '../src/studio/bodyChat/client';
import { historyEvidence } from '../src/studio/bodyChat/history';
import { nextField } from '../src/studio/bodyChat/interview';
import { choose, exclude, initial, prepare, reply, resolve, type Session } from '../src/studio/bodyChat/session';

const start=choose(reply(initial,prepare(initial,'운동 상담 이어가기')),'goal','체력 키우기');
const activity='주말마다 배드민턴을 쳐요';
const experience='한동안 클라이밍을 했어요';
const message=activity+'. '+experience+'.';
const quotes=[{field:'activity',quote:activity},{field:'experience',quote:experience}] as const;
const hint=followupHint({questionId:'activity',reasonCode:'missingHistory',quotes:[...quotes]});
const assisted=(s:Session,text:string)=>reply(s,prepare(s,text),hint);

test('원문에서 서로 다른 현재 활동과 과거 경험을 찾아 확인하고 이미 답한 질문을 다시 묻지 않는다',()=>{
  for(const text of [message,experience+'. '+activity+'.']){
    const plan=prepare(start,text);
    expect(plan.proposals).toEqual({});
    expect(followupRequest(start,plan)?.context.cues).toContain('personalHistory');
    const pending=assisted(start,text);
    expect(pending.pending).toEqual({activity,experience});
    expect(pending.answers).toEqual(start.answers);
    expect(nextField(resolve(pending,true))).toBe('place');
    expect(nextField(resolve(exclude(pending,'activity'),true))).toBe('activity');
    expect(resolve(pending,false).answers).toEqual(start.answers);
  }
});

test('부정·정정·불확실·같은 항목의 복수 문장·잘린 인용은 모델이 골라도 채택하지 않는다',()=>{
  for(const text of [activity+'. 지금은 안 쳐요.',activity+'. 지금은 관뒀어요.',activity+'. 지금은 쉬는 중이에요.',activity+'. 아마 그럴 거예요.',activity+'. 아니에요.',
    activity+'. 주말에 축구를 해요.',activity+'. '+activity,'친구가 '+activity,'배드민턴을 치고 싶어요','배드민턴 경기를 시청해요']){
    expect(historyEvidence(text),text).toEqual({});
    expect(assisted(start,text).pending?.activity,text).not.toEqual(activity);
  }
  expect(prepare(start,'평소에 산책해요. 지금은 쉬는 중이에요.').proposals.activity).toBeUndefined();
  const compound='배드민턴을 배웠고 지금은 수영을 해요';
  const ambiguous=followupHint({questionId:null,reasonCode:'abstain',quotes:[{field:'activity',quote:compound}]});
  const mixed=reply(start,prepare(start,compound),ambiguous);
  expect(mixed.pending).toEqual({experience:'배드민턴을 배웠고',activity:'지금은 수영을 해요'});
  const forged=followupHint({questionId:null,reasonCode:'abstain',
    quotes:[{field:'activity',quote:'배드민턴을 쳐요'},{field:'experience',quote:activity}]});
  expect(reply(start,prepare(start,message),forged).pending).toBeUndefined();
  const previous=choose(start,'activity','생활 속 걷기');
  expect(assisted({...previous,skipped:['experience']},message).pending).toBeUndefined();
});

test('남은 질문 하나에도 추가 근거가 있을 때만 호출하고 이미 아는 설명은 직접 처리한다',()=>{
  const last=choose(choose(choose(start,'place','집'),'minutes','20분'),'activity','생활 속 걷기');
  expect(nextField(last)).toBe('experience');
  expect(assistanceRequest(last,prepare(last,'잠시만요'))).toBeNull();
  const request=followupRequest(last,prepare(last,experience));
  expect(request?.allowed).toEqual(['experience']);
  expect(request?.context.cues).toContain('personalHistory');
  expect(JSON.stringify(request)).not.toContain('생활 속 걷기');
  expect(nextField(resolve(assisted(last,experience),true))).toBe('frequency');
  for(const q of ['잠시만요','운동을 매번 그만둬요','야근이 잦아요','골격근량이 뭔가요?','체지방량과 체지방률의 차이는?'])
    expect(assistanceRequest(start,prepare(start,q)),q).toBeNull();
  expect(assistanceRequest(start,prepare(start,'야근도 잦고 기구 사용이 막막해요'))?.kind).toBe('followup');
});

test('두 문장에 모델 요청 한 번으로 답하고 단일 질문과 용어 설명에서 추가 호출이 없다',async({page})=>{
  const calls:string[]=[];
  await page.route('**/consultation/**',route=>{
    calls.push(route.request().url().split('/').pop() ?? '');
    return route.fulfill({json:{version:1,model:'qwen3:4b-instruct-2507-q4_K_M',
      questionId:'place',reasonCode:'missingSetting',quotes}});
  });
  await page.goto('/');
  await page.getByRole('button',{name:/체성분 상담/}).click();
  const dialog=page.getByRole('dialog');
  const click=(name:string)=>dialog.getByRole('button',{name,exact:true}).click();
  const send=async(text:string)=>{
    await dialog.getByRole('textbox').fill(text);
    await click('질문 보내기');
  };
  await click('운동 상담 이어가기');
  await click('체력 키우기');
  await dialog.getByLabel(/이 기기의 AI로 설명/).check();
  await send(message);
  await expect(dialog.getByText(/로컬 AI가 답변에서 찾은/)).toBeVisible();
  await click('모두 맞아요');
  await send('골격근량이 뭔가요?');
  await send('야근이 잦아요');
  await click('퇴근 후');
  await expect(dialog.locator('.bc-interview')).toContainText(activity);
  await expect(dialog.locator('.bc-interview')).toContainText(experience);
  expect(calls).toEqual(['next']);
});

test('과거 활동과 현재 운동의 중복을 막고 제삼자·미래·구매·예약을 운동으로 기록하지 않는다',()=>{
  for(const past of ['자전거를 탔어요','한동안 운동을 했습니다']){
    const text=activity+'. '+past+'.';
    const plan=prepare(start,text);
    expect(plan.proposals).toEqual({});
    expect(followupRequest(start,plan)?.context.known).toEqual(['purpose']);
    const suggestion=followupHint({questionId:null,reasonCode:'abstain',quotes:[
      {field:'activity',quote:activity},{field:'experience',quote:past}]});
    expect(reply(start,plan,suggestion).pending).toEqual({activity,experience:past});
  }
  for(const text of ['형이 배드민턴을 쳐요','다음 달부터 배드민턴을 쳐요','배드민턴 라켓을 구매했어요',
    '배드민턴 레슨을 예약했어요','테니스 레슨을 결제했어요','형이 수영을 해요','내년부터 수영을 해요']){
    const plan=prepare(start,text);
    if(text.startsWith('형이'))expect(assistanceRequest(start,plan)).toBeNull();
    expect(historyEvidence(text),text).toEqual({});
    expect(plan.proposals,text).toEqual({});
  }
});
