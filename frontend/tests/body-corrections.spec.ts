import { expect, test } from '@playwright/test';
import { assistanceRequest } from '../src/studio/bodyChat/client';
import { nextField, type Field } from '../src/studio/bodyChat/interview';
import { choose, exclude, initial, prepare, reply, resolve, skip, type Session } from '../src/studio/bodyChat/session';

const send=(s:Session,q:string)=>reply(s,prepare(s,q));
const start=choose(send(initial,'운동 상담 이어가기'),'goal','체력 키우기');
const history=send(start,'예전에는 수영했는데 요즘은 야근 때문에 거의 못 하고 있어요.');
const complete:Session={...resolve(history,true),body:{source:'manual',measuredOn:'2026-01-01',
  device:'',conditions:'',confirmedBy:'',confirmedAt:'',values:[{metric:'fatPercent',unit:'%',value:25,page:null,region:''}]},
  answers:{...resolve(history,true).answers,availability:'퇴근 후',place:'집',minutes:'20분'}};
const reason='야근 때문이 아니라 기구 사용이 막막했어요';

test('원문에서 한 항목만 정정하며 확인·거절 전에 다른 답변과 측정값을 건드리지 않는다',()=>{
  const cases:[string,Field,string][]=[
    ['장소는 집 말고 공원으로 바꿔 주세요','place','공원'],
    ['아까 집이 아니라 헬스장이에요','place','헬스장이에요'],
    ['운동 시간은 30분으로 수정해 주세요','minutes','30분'],
    ['퇴근 후 말고 주말 오전으로 바꿀게요','availability','주말 오전'],
    ['목표는 근력 키우기로 수정할게요','goal','근력 키우기'],
    ['목표를 체지방 관리로 바꿔 주세요','goal','체지방 관리'],
    ['평소 활동은 생활 속 걷기로 바꿔 주세요','activity','생활 속 걷기'],
    ['운동 경험은 운동 처음으로 정정할게요','experience','운동 처음'],
    [reason,'barrier','기구 사용이 막막했어요'],
  ];
  for(const [q,key,value] of cases){
    const plan=prepare(complete,q);
    expect(assistanceRequest(complete,plan),q).toBeNull();
    const draft=reply(complete,plan,{kind:'followup',next:'activity',history:[{field:'activity',quote:q}]});
    expect(draft.pending,q).toEqual({[key]:value});
    expect(draft.answers).toEqual(complete.answers);
    expect(draft.body).toBe(complete.body);
    expect(send(draft,'아니요').answers).toEqual(complete.answers);
    const applied=send(send(draft,'골격근량이 뭔가요?'),'네');
    expect(applied.answers).toEqual({...complete.answers,[key]:value});
    expect(send(applied,'네').answers).toEqual(applied.answers);
  }
});

test('이유에 딸린 다음 질문은 확인 후에만 바뀌고 기존 제안의 제외·재정정도 반영한다',()=>{
  const known=resolve(history,true);
  expect(nextField(known)).toBe('availability');
  const draft=send({...known,suggested:'place'},reason);
  expect(nextField(resolve(draft,true))).toBe('support');
  expect(nextField(resolve(draft,false))).toBe('availability');
  const pending=send(history,reason);
  expect(pending.pending).toEqual({...history.pending,barrier:'기구 사용이 막막했어요'});
  expect(nextField(resolve(exclude(pending,'barrier'),true))).toBe('place');
  expect(nextField(resolve(pending,true))).toBe('support');
  const changed=send(pending,'이유는 교대 근무로 바꿔 줘');
  expect(nextField(resolve(changed,true))).toBe('availability');
  expect(nextField(resolve(send(skip(known),'장소를 야외로 바꿔주세요'),true))).toBe('minutes');
});

test('기존 값 불일치·불확실한 표현은 강제로 덮어쓰지 않고 해당 항목만 다시 묻는다',()=>{
  for(const [q,key] of [['30분이 아니라 15분이에요','minutes'],['운동 시간을 10~30분으로 수정해 주세요','minutes'],
    ['공원이 아니라 야외예요','place'],['장소는 공원이나 헬스장으로 바꿔 주세요','place'],
    ['장소만 다시 답할게요','place'],['장소를 30분으로 바꿔 줘','place']] as const){
    const s=send(complete,q);
    expect(s.answers,q).toEqual(complete.answers);
    expect(s.pending,q).toBeUndefined();
    expect(nextField(s),q).toBe(key);
    expect(s.body).toBe(complete.body);
    expect(skip(s).answers).toEqual(complete.answers);
  }
  const pending=send(complete,'장소를 야외로 수정할게요');
  const stale=send(pending,'집 말고 공원으로 바꿔 주세요');
  expect(send(stale,'네').answers.place).toBe('집');
});

test('정정과 측정값 변경, 보류·종료·타인·질문을 구분한다',()=>{
  for(const q of ['친구 장소를 야외로 바꿔 주세요','장소를 야외로 바꿔도 되나요?', '장소를 야외로 바꾸지 마세요',
    '장소는 야외로, 운동 시간은 30분으로 바꾸지 마세요','장소를 야외로 바꿔 주세요. 기록하지 마세요']){
    const s=send(complete,q);
    expect(s.pending,q).toBeUndefined();
    expect(s.answers,q).toEqual(complete.answers);
  }
  expect(send(complete,'체지방률을 20%로 수정해 주세요').body).toBeNull();
  const held=send(send(complete,reason),'장소를 야외로 바꾸려는데 무릎이 아파요');
  expect(held.phase).toBe('held');
  expect(held.pending).toBeUndefined();
  expect(send(held,reason).answers).toEqual(complete.answers);
  const done=send(complete,'여기까지 들을게요');
  expect(send(done,reason)).toBe(done);
});

test('확인된 답을 한 항목씩 바꾸고 후속 질문과 최종 요약을 확인한다',async({page})=>{
  const calls:string[]=[];
  await page.route('**/consultation/**',route=>{calls.push(route.request().url());return route.abort();});
  await page.goto('/');
  await page.getByRole('button',{name:/체성분 상담/}).click();
  const dialog=page.getByRole('dialog');
  const panel=dialog.locator('.bc-interview');
  const click=(name:string)=>dialog.getByRole('button',{name,exact:true}).click();
  const ask=async(text:string)=>{
    await dialog.getByRole('textbox').fill(text);
    await click('질문 보내기');
  };
  await click('운동 상담 이어가기');
  await dialog.getByLabel(/이 기기의 AI로 설명/).check();
  await click('체력 키우기');
  await ask('예전에는 수영했는데 요즘은 야근 때문에 거의 못 하고 있어요.');
  for(const item of ['모두 맞아요','퇴근 후','집','20분'])await click(item);
  await ask(reason);
  await expect(panel).not.toContainText('어떤 부분에서');
  await click('맞아요');
  await expect(panel).toContainText('어떤 부분에서');
  await click('자세 익히기');
  await ask('30분이 아니라 15분이에요');
  await expect(panel).toContainText('가능 시간 수정 중 · 기존 답변 20분');
  await click('수정 취소');
  await ask('운동 시간은 30분으로 수정해 주세요');
  await click('맞아요');
  await click('여기까지 들을게요');
  for(const item of ['시간 · 30분','장소 · 집','자세 익히기','가능한 때 · 퇴근 후','기구 사용이 막막했어요'])await expect(panel).toContainText(item);
  await expect(panel).not.toContainText('20분');
  expect(calls).toEqual([]);
});

test('시간 부족과 운동 시간을 구분하고 요가의 마지막 글자를 조사로 빼지 않는다',()=>{
  for(const cause of ['시간 부족','시간이 부족했어요']){
    const s=choose(complete,'barrier',cause);
    const draft=send(s,'집에서 15분 가능해요. 체력을 기르고 싶어요.');
    const result=send(draft,cause+' 말고 기구 사용이 막막했어요');
    expect(result.pending).toEqual({...draft.pending,barrier:'기구 사용이 막막했어요'});
    expect(result.pending?.minutes).toBe('15분');
    expect(nextField(resolve(result,true))).toBe('support');
  }
  const yoga=send(send(complete,'평소 활동은 요가로 바꿔 주세요'),'네');
  for(const q of ['요가 말고 산책으로 바꿔줘','요가가 아니라 산책이에요']){
    const draft=send(yoga,q);
    expect(draft.body).toBe(complete.body);
    expect(draft.pending?.activity).toContain('산책');
  }
});

test('목표 이름 속 체지방과 실제 측정 정정을 구별하고 대기 중인 다른 항목은 유지한다',()=>{
  for(const q of ['체지방 관리가 아니라 체력 키우기예요','체중 관리가 아니라 근력 키우기예요']){
    const s=send(complete,q);
    expect(s.body).toBe(complete.body);
    expect(nextField(s)).toBe('goal');
  }
  for(const q of ['체지방률을 잘못 입력했어요. 목표도 수정할게요','체중을 잘못 입력했어요. 목표도 수정할게요',
    '키를 잘못 입력했어요. 목표도 수정할게요','체력 키우기가 아니라 체중을 잘못 입력했어요']){
    expect(send(complete,q).body,q).toBeNull();
  }
  const s=send(start,'집에서 20분 가능해요. 체력을 기르고 싶어요.');
  for(const q of ['장소만 바꿔 주세요','장소만 수정하고 싶어요']){
    const changed=send(s,q);
    expect(changed.pending).toEqual({minutes:'20분',goal:'체력을 기르고 싶어요'});
    expect(nextField(resolve(changed,true))).toBe('place');
  }
  expect(send(s,'장소를 공원으로 바꿔주세요?').pending).toEqual(s.pending);
});
