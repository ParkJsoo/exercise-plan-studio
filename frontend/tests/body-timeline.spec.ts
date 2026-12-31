import { expect, test } from '@playwright/test';
import { assistanceRequest, followupHint, followupRequest } from '../src/studio/bodyChat/client';
import { nextField, remaining } from '../src/studio/bodyChat/interview';
import { choose, exclude, initial, prepare, reply, resolve, skip, type Session } from '../src/studio/bodyChat/session';

const send=(s:Session,q:string)=>reply(s,prepare(s,q));
const start=choose(send(initial,'운동 상담 이어가기'),'goal','체력 키우기');
const busy='예전에는 수영했는데 요즘은 야근 때문에 거의 못 하고 있어요.';
const active='한때는 클라이밍을 했고 지금은 주말마다 배드민턴을 쳐요';

test('운동 경험, 현재 활동과 일정 제약을 원문에서 따로 확인하고 시간대를 묻는다',()=>{
  const draft=send(start,busy);
  expect(draft.pending).toEqual({experience:'예전에는 수영했는데',activity:'거의 못 하고 있어요',barrier:'야근 때문에'});
  expect(draft.answers).toEqual(start.answers);
  expect(assistanceRequest(start,prepare(start,busy))).toBeNull();
  expect(remaining(resolve(draft,true))).toEqual(['availability','place','minutes']);
  expect(remaining(resolve(exclude(draft,'barrier'),true))).toEqual(['place','minutes']);
  expect(remaining(resolve(exclude(draft,'activity'),true))).toEqual(['availability','activity','place','minutes']);
  expect(remaining(resolve(draft,false))).toEqual(remaining(start));
  const changed=choose(resolve(draft,true),'barrier','기구 사용이 막막했어요');
  expect(nextField(changed)).toBe('support');
});

test('현재와 과거 순서, 쉼표와 띄어쓰기가 달라도 인용은 원문 그대로 보존한다',()=>{
  for(const [text,experience,activity] of [
    [active,'한때는 클라이밍을 했고','지금은 주말마다 배드민턴을 쳐요'],
    ['전에는 수영했지만, 요즘은 테니스를 쳐요.','전에는 수영했지만','요즘은 테니스를 쳐요'],
    ['지금은 요가를 하고 예전에는 수영을 했어요','예전에는 수영을 했어요','지금은 요가를 하고'],
    ['수영을 배웠는데 요즘은 운동을 쉬고 있어요.','수영을 배웠는데','요즘은 운동을 쉬고 있어요'],
    ['전에는 수영을 했는데 지금은 운동을 거의 안 해요','전에는 수영을 했는데','지금은 운동을 거의 안 해요'],
    ['예전엔 테니스를 쳤지만 지금은 교대 근무 때문에 운동을 거의 못해요.','예전엔 테니스를 쳤지만','운동을 거의 못해요']
  ] as const){
    const draft=send(start,text);
    expect(draft.done,text).toBe(false);
    expect(draft.pending,text).toMatchObject({experience,activity});
    for(const quote of Object.values(draft.pending ?? {})) expect(text).toContain(quote);
  }
});

test('두 답변이 이미 있으면 모델은 남은 주제만 고르고 거절·건너뛰기·보류를 존중한다',()=>{
  const plan=prepare(start,active);
  const request=followupRequest(start,plan);
  expect(request?.context.known).toEqual(expect.arrayContaining(['activity','experience']));
  expect(request?.allowed).toEqual(['place','minutes']);
  const hint=followupHint({questionId:'minutes',reasonCode:'missingSetting',quotes:[{field:'activity',quote:active}]});
  const draft=reply(start,plan,hint);
  expect(draft.pending?.activity).toBe('지금은 주말마다 배드민턴을 쳐요');
  expect(nextField(resolve(draft,true))).toBe('minutes');
  expect(send(draft,'골격근량이 뭔가요?').pending).toEqual(draft.pending);
  const skipped=send(skip(start),active);
  expect(skipped.pending?.activity).toBeUndefined();
  expect(resolve(skipped,true).skipped).toEqual(['activity']);
  const held=send(draft,'무릎이 아파요');
  expect(held.pending).toBeUndefined();
  expect(send(held,busy).phase).toBe('held');
});

test('명확하지 않은 대비, 부정·질문·정정은 하나의 사실로 합치거나 인용하지 않는다',()=>{
  for(const text of [
    '친구가 수영을 배웠고 지금은 요가를 해요','수영을 배우지 않았는데 지금은 요가를 해요',
    '수영을 배웠는데 요즘은 운동하고 싶어요','수영을 배웠고 지금은 수영을 해요. 아니에요.',
    '예전에는 수영을 배웠고 지금은 테니스 수업을 예약했어요','수영을 배웠고 지금은 요가를 해요?',
    '수영을 배웠고 지금은 야근이 없어요','수영을 배웠는데 요즘은 야근 때문에 못 하는 것 같아요',
    '수영을 배웠고 지금은 운동을 해요. 정정할게요.'
  ]){
    const s=send(start,text);
    expect(s.pending,text).toBeUndefined();
    expect(s.answers,text).toEqual(start.answers);
    expect(nextField(s),text).toBe('activity');
  }
  expect(send(start,'수영을 배웠는데 요즘은 무릎이 아파서 운동을 못 해요').phase).toBe('held');
  expect(send(start,'수영을 배웠고 지금은 운동을 해요. 상담을 마칠게요').done).toBe(true);
});

test('일정 때문에 운동이 줄었다는 답변은 추가 호출이나 같은 질문 없이 상담 요약까지 이어진다',async({page})=>{
  const requests:string[]=[];
  await page.route('**/consultation/**',route=>{requests.push(route.request().url());return route.abort();});
  await page.goto('/');
  await page.getByRole('button',{name:/체성분 상담/}).click();
  const dialog=page.getByRole('dialog');
  const click=(name:string)=>dialog.getByRole('button',{name,exact:true}).click();
  await click('운동 상담 이어가기');
  await click('체력 키우기');
  await dialog.getByLabel(/로컬 AI로 질문 분류/).check();
  await dialog.getByRole('textbox').fill(busy);
  await click('질문 보내기');
  const panel=dialog.locator('.bc-interview');
  await expect(panel).toContainText('평소 활동 · 거의 못 하고 있어요');
  await expect(panel).toContainText('이어가기 어려운 이유 · 야근 때문에');
  await click('모두 맞아요');
  await click('퇴근 후');
  await click('집');
  await click('20분');
  await expect(panel).toContainText('전문가와 상의할 내용');
  await expect(panel).toContainText('운동 경험 · 예전에는 수영했는데');
  expect(requests).toEqual([]);
});

test('일정 제약은 체성분 판정과 구분하며 장소·시간과 검토 중인 다른 항목을 보존한다',()=>{
  const pending=send(start,'집에서 20분 가능해요. 체력을 키우고 싶어요.');
  for(const text of ['예전에 수영했는데 요즘은 야근이 많아서 운동을 못 해요','수영을 했는데 요즘은 시간이 부족해요','예전에는 수영을 배웠는데 요즘은 야근이 많아요']){
    const result=send(pending,text);
    expect(result.turns.at(-1)?.topic).toBe('exercise');
    expect(result.pending).toMatchObject(pending.pending ?? {});
    expect(nextField(resolve(result,true))).toBe('availability');
  }
  const unclear=send(pending,'수영을 배웠는데 요즘은 운동하고 싶어요');
  expect(unclear.pending).toEqual(pending.pending);
  expect(unclear.turns.at(-1)?.answer).toContain('각각 한 문장씩');
  const pair='예전에는 수영을 했고 지금은 요가를 해요.';
  for(const text of [pair+' 집에서 20분 가능해요.','집에서 20분 가능해요. '+pair]){
    expect(send(start,text).pending).toEqual({place:'집',minutes:'20분',activity:'지금은 요가를 해요',experience:'예전에는 수영을 했고'});
  }
});

test('경험이 있지만 요즘 쉬는 이유가 없으면 이유부터 묻고 수정·건너뛰기를 존중한다',()=>{
  const draft=send(start,'수영을 배웠는데 요즘은 운동을 쉬고 있어요.');
  expect(assistanceRequest(start,prepare(start,'수영을 배웠는데 요즘은 운동을 쉬고 있어요.'))).toBeNull();
  const confirmed=resolve(draft,true);
  expect(nextField(confirmed)).toBe('barrier');
  expect(nextField(skip(confirmed))).toBe('place');
  expect(nextField(choose(confirmed,'activity','생활 속 걷기'))).toBe('place');
  expect(nextField(choose(confirmed,'barrier','잦은 야근'))).toBe('availability');
  expect(nextField(resolve(exclude(draft,'activity'),true))).toBe('activity');
  for(const experience of ['운동 처음','운동 경험이 없어요','잘 모르겠어요']){
    expect(nextField(choose(confirmed,'experience',experience))).toBe('place');
  }
});

test('과거와 현재를 설명하면서 장소나 시간을 다시 말하면 오래된 제안을 확정하지 않는다',()=>{
  const draft=send(start,'집에서 20분 가능해요. 체력을 키우고 싶어요.');
  const past='수영을 배웠고 지금은 운동을 쉬어요. ';
  const confirm=(extra:string)=>send(send(draft,past+extra),'네').answers;
  expect(confirm('공원에서 30분 가능해요.')).toMatchObject({place:'공원',minutes:'30분'});
  expect(confirm('저녁에 30분 가능해요.')).toMatchObject({place:'집',minutes:'30분'});
  const denied=confirm('20분은 안 될 것 같아요.');
  expect(denied.minutes).toBeUndefined();
  expect(denied.place).toBe('집');
  expect(confirm('집은 어려워요.').place).toBeUndefined();
  const morning=send(start,'집에서 20분 가능해요. 아침에 가능해요. 체력을 키우고 싶어요.');
  expect(morning.pending?.availability).toContain('아침');
  for(const text of ['저녁에 가능해요.','저녁에 30분 가능해요.']){
    expect(send(send(morning,past+text),'네').answers.availability).toBe('저녁');
  }
  expect(send(send(morning,past+'아침은 어려워요.'),'네').answers.availability).toBeUndefined();
});
