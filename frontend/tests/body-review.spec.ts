import { expect, test } from '@playwright/test';
import { choose, exclude, initial, prepare, reply, resolve, skip, type Session } from '../src/studio/bodyChat/session';
import { nextField } from '../src/studio/bodyChat/interview';

const send=(state:Session,text:string)=>reply(state,prepare(state,text));
const start=send(initial,'운동 상담 이어가기');
const original=choose(start,'goal','근력 키우기');
const message='체력을 키우고 싶어요. 평소에 산책해요. 수영을 배웠어요.';

test('일부 제안을 제외해도 기존 답변, 건너뛴 항목과 나머지 후보를 유지한다',()=>{
  const draft=send(skip(original),message);
  const partial=exclude(exclude({...draft,suggested:'minutes'},'goal'),'activity');
  expect(partial.pending).toEqual({experience:'수영을 배웠어요'});
  expect(partial.suggested).toBeUndefined();
  expect(exclude(partial,'goal')).toBe(partial);
  expect(draft.pending?.goal).toBeTruthy();
  const confirmed=resolve(partial,true);
  expect(confirmed.answers).toEqual({...original.answers,experience:'수영을 배웠어요'});
  expect(confirmed.skipped).toEqual(['activity']);
  expect(nextField(confirmed)).toBe('place');
  expect(resolve(confirmed,true)).toBe(confirmed);
  expect(exclude(partial,'experience').pending).toBeUndefined();
});

test('확인 중에는 추가 답변과 질문을 구분하고 중단·보류·철회 뒤에 후보를 잘못 적용하지 않는다',()=>{
  const draft=send(start,message);
  const follow=send(send(draft,'음 잠시만요'),'골격근량이 뭔가요?');
  expect(follow.pending).toEqual(draft.pending);
  expect(send(follow,'잠시만요 제안을 살펴볼게요').pending).toEqual(draft.pending);
  const faq=send(follow,'체지방률을 볼 때 수분은 제외해요?');
  expect(faq.pending).toEqual(draft.pending);
  expect(faq.turns.at(-1)?.topic).toBe('ratio');
  const more=send(follow,'집에서 20분 가능해요');
  expect(more.pending).toEqual({...draft.pending,place:'집',minutes:'20분'});
  const paused=send(more,'여기까지 들을게요');
  expect(send(paused,'맞아요')).toBe(paused);
  expect(exclude(paused,'goal')).toBe(paused);
  expect(send({...paused,done:false},'네').answers).toEqual(more.pending);
  for(const text of ['다시 답할게요','운동을 정정할게요','수영은 아니에요','무릎이 아파요','지금은 안 걸어요','전부 지워주세요','산책은 빼 주세요']){
    const s=send(draft,text);
    expect(s.pending,text).toBeUndefined();
    expect(resolve(s,true).answers).toEqual({});
  }
});

test('한 항목만 빼고 확인하면 해당 항목부터 다시 물어본다',async({page})=>{
  await page.goto('/');
  await page.getByRole('button',{name:/체성분 상담/}).click();
  const dialog=page.getByRole('dialog');
  const click=(name:string)=>dialog.getByRole('button',{name,exact:true}).click();
  await click('운동 상담 이어가기');
  await dialog.getByRole('textbox').fill(message);
  await click('질문 보내기');
  await click('평소 활동 제안 제외');
  await click('모두 맞아요');
  const panel=dialog.locator('.bc-interview');
  await expect(panel).toContainText('운동 경험 · 수영을 배웠어요');
  await expect(panel).not.toContainText('산책');
  await expect(panel).toContainText('요즘 평소에 하는 활동이 있나요?');
});

test('확인 대기 중 덧붙인 일정과 도움 요청을 확인 후의 질문에 반영한다',()=>{
  const draft={...send(start,message),suggested:'place' as const};
  for(const [text,expected] of [['야근이 잦아요','availability'],['야근이 많아서 운동을 못 해요','availability'],['기구 사용이 막막해요','support']] as const){
    const extra=send(draft,text);
    expect(extra.pending).toEqual(draft.pending);
    expect(nextField(resolve(extra,true))).toBe(expected);
    expect(nextField(resolve(extra,false))).toBe('goal');
  }
});
