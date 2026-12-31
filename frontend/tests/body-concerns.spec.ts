import { expect, test } from '@playwright/test';
import { assistanceRequest, followupHint, followupRequest } from '../src/studio/bodyChat/client';
import { nextField, remaining } from '../src/studio/bodyChat/interview';
import { choose, initial, prepare, reply, resolve, skip, type Session } from '../src/studio/bodyChat/session';

const send=(state:Session,text:string)=>reply(state,prepare(state,text));
const start=choose(send(initial,'운동 상담 이어가기'),'goal','체력 키우기');
const repeated=send(start,'운동을 매번 그만둬요');

test('운동을 반복해서 그만둔 경험과 현재 대화를 마치는 의사를 구분한다',()=>{
  for(const input of ['운동을 매번 그만둬요','매번 운동을 그만두게 돼요','운동을 꾸준히 이어가기 어려워요','운동은 늘 작심삼일이에요']){
    const s=send(initial,input);
    expect(s.done,input).toBe(false);
    expect(s.pending,input).toBeUndefined();
    expect(nextField(s),input).toBe('barrier');
  }
  for(const input of ['오늘은 그만할래요','운동을 매번 그만둬요. 상담은 여기까지 할게요','운동을 그만하고 싶어요',
    '운동을 매번 그만둬요. 상담을 종료하고 싶어요.', '운동을 매번 그만두는데 상담을 끝내고 싶어요']){
    const s=send(repeated,input);
    expect(s.done,input).toBe(true);
    expect(followupRequest(repeated,prepare(repeated,input))).toBeNull();
  }
});

test('이유를 확인한 뒤에만 후속 질문을 바꾸고 수정·건너뛰기와 체성분 질문을 기억한다',()=>{
  const pending=send(repeated,'야근 때문에 시간이 부족해요');
  expect(pending.pending).toEqual({barrier:'야근 때문에 시간이 부족해요'});
  expect(nextField(resolve(pending,false))).toBe('barrier');
  const scheduled=resolve(pending,true);
  expect(nextField(scheduled)).toBe('availability');
  const edit=choose(scheduled,'barrier','');
  expect(nextField(skip(edit))).toBe('availability');
  const changed=resolve(send(edit,'기구 사용이 막막했어요'),true);
  expect(remaining(changed)).toEqual(['support','activity','place','minutes','experience']);
  const faq=send(changed,'골격근량이 뭔가요?');
  expect(faq.turns.at(-1)?.topic).toBe('muscle');
  expect(nextField(faq)).toBe('support');
  const accepted=resolve(send(faq,'자세 익히기'),true);
  expect(accepted.answers.support).toBe('자세 익히기');
  expect(nextField(accepted)).toBe('activity');
  expect(nextField(send(skip(faq),'기구 사용법이 막막해요'))).toBe('activity');
});

test('두 가지 어려움 중 모델이 우선순위를 고르고 다음 요청은 이미 답한 내용과 원문을 제외한다',()=>{
  const text='야근도 잦고 기구 사용이 막막해요';
  const plan=prepare(start,text);
  const request=followupRequest(start,plan);
  expect(request?.allowed).toEqual(['availability','support']);
  expect(request?.context.cues).toEqual(expect.arrayContaining(['unfamiliar','scheduleBarrier']));
  const s=reply(start,plan,followupHint({questionId:'support',reasonCode:'unfamiliar',quotes:[]}));
  expect(nextField(s)).toBe('support');
  const next=followupRequest(s,prepare(s,'운동 선택'));
  expect(next?.allowed).toEqual(['availability']);
  expect(next?.context.known).toContain('support');
  expect(JSON.stringify(next)).not.toContain(text);
  expect(nextField(reply(start,plan))).toBe('availability');
});

test('원문과 일치하는 중단 사유만 제안하며 상태·제한이나 타인의 사정을 자동으로 기록하지 않는다',()=>{
  const text='사람이 많은 곳은 부담돼요';
  const plan=prepare(repeated,text);
  const hint=(quote:string)=>followupHint({questionId:null,reasonCode:'abstain',quotes:[{field:'barrier',quote}]});
  expect(reply(repeated,plan,hint('부담돼요')).pending).toBeUndefined();
  expect(reply(repeated,plan,hint(text)).pending).toEqual({barrier:text});
  expect(reply(start,prepare(start,text),hint(text)).pending).toBeUndefined();
  for(const input of ['친구가 매번 운동을 그만둬요','야근이 아니라 교대 근무예요','연락처를 알려줄게요','무릎이 아파서 매번 그만둬요']){
    const p=prepare(repeated,input);
    expect(followupRequest(repeated,p)).toBeNull();
    expect(reply(repeated,p,hint(input)).pending).toBeUndefined();
  }
  const held=send(send(repeated,'기구 사용이 막막했어요'),'지금 무릎이 아파요');
  expect(held.phase).toBe('held');
  expect(held.pending).toBeUndefined();
  expect(send(held,'운동을 매번 그만둬요').phase).toBe('held');
});

test('운동을 이어가기 어려운 이유를 묻고 기본 질문으로 복구한 뒤 확정된 항목만 남긴다',async({page})=>{
  const calls:string[][]=[];
  await page.route('**/consultation/next',route=>{
    calls.push(route.request().postDataJSON().allowed);
    if(calls.length>1)return route.fulfill({status:503});
    return route.fulfill({json:{version:1,model:'qwen3:4b-instruct-2507-q4_K_M',
      questionId:'barrier',reasonCode:'repeatStop',quotes:[]}});
  });
  await page.goto('/');
  await page.getByRole('button',{name:/체성분 상담/}).click();
  const box=page.getByRole('dialog');
  const click=(name:string)=>box.getByRole('button',{name,exact:true}).click();
  const submit=async(text:string)=>{
    await box.getByRole('textbox').fill(text);
    await click('질문 보내기');
  };
  await click('운동 상담 이어가기');
  await box.getByLabel(/로컬 AI로 질문 분류/).check();
  await submit('체력을 키우고 싶어요. 운동을 매번 그만둬요.');
  await click('맞아요');
  await expect(box.getByText('로컬 AI가 고른 다음 질문')).toBeVisible();
  await submit('기구 사용이 막막했어요');
  await expect(box.getByRole('status')).toContainText('기본 질문');
  await click('맞아요');
  await click('운동 선택');
  expect(calls).toEqual([['barrier'],['support']]);
  await expect(box.getByText('도움이 필요한 부분 · 운동 선택')).toBeVisible();
  await expect(box.getByText('요즘 평소에 하는 활동이 있나요?')).toBeVisible();
  await click('여기까지 들을게요');
  await click('대화 이어가기');
  await expect(box.getByText('요즘 평소에 하는 활동이 있나요?')).toBeVisible();
});

test('다른 사람과 부정한 경험, 확인을 취소한 단서는 다음 질문을 바꾸지 않는다',()=>{
  for(const text of ['친구가 매번 운동을 그만둬요','기구 사용이 막막하지 않아요','요즘은 야근이 없어요']){
    const s=send(start,text);
    expect(s.done,text).toBe(false);
    expect(nextField(s),text).toBe('activity');
    expect(s.pending,text).toBeUndefined();
    expect(followupRequest(start,prepare(start,text))?.context.cues ?? []).toEqual([]);
  }
  const pending=send(start,'체력을 키우고 싶어요. 운동을 매번 그만둬요.');
  for(const s of [send(pending,'다시 답하고 싶어요'),resolve(pending,false),send(pending,'아니요')]){
    expect(s.pending).toBeUndefined();
    expect(s.answers).toEqual(start.answers);
    expect(nextField(s)).toBe('activity');
  }
});

test('다른 사람의 중단 경험과 종료 전 질문은 상담 종료로 처리하지 않는다',()=>{
  const text='친구가 매번 운동을 그만둬요';
  for(const state of [initial,start]){
    const plan=prepare(state,text);
    expect(assistanceRequest(state,plan)).toBeNull();
    expect(reply(state,plan).done).toBe(false);
  }
  const faq=send(start,'상담을 마치기 전에 골격근량이 뭔가요?');
  expect(faq.done).toBe(false);
  expect(faq.turns.at(-1)?.topic).toBe('muscle');
});
