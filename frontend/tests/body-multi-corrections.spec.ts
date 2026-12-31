import { expect, test } from '@playwright/test';
import { assistanceRequest } from '../src/studio/bodyChat/client';
import { nextField } from '../src/studio/bodyChat/interview';
import { choose, exclude, initial, prepare, reply, resolve, type Session } from '../src/studio/bodyChat/session';

const send=(s:Session,q:string)=>reply(s,prepare(s,q));
const start=choose(send(initial,'운동 상담 이어가기'),'goal','체력 키우기');
const current:Session={...start,answers:{...start.answers,place:'집',minutes:'20분',availability:'퇴근 후',barrier:'잦은 야근'},
  body:{source:'manual',measuredOn:'2026-01-01',device:'',conditions:'',confirmedBy:'',confirmedAt:'',
    values:[{metric:'fatPercent',unit:'%',value:25,page:null,region:''}]}};
const pair='장소는 야외로 바꾸고 시간은 30분으로 해줘';

test('복수 정정은 각 원문을 대조한 다음 한 번에 제안한다',()=>{
  for(const q of [pair,'장소는 야외로, 운동 시간은 30분으로 바꿔 주세요','집 말고 야외, 20분 말고 30분',
    '시간은 30분으로 하고 장소는 야외로 바꿔줘','장소는 집이 아니라 야외로, 20분이 아니라 30분이에요',
    '장소는 야외로, 시간은 30분으로']){
    const plan=prepare(current,q);
    expect(assistanceRequest(current,plan),q).toBeNull();
    const draft=reply(current,plan);
    expect(draft.pending,q).toEqual({place:'야외',minutes:'30분'});
    expect(draft.answers).toEqual(current.answers);
    expect(draft.body).toBe(current.body);
    expect(send(draft,'맞아요').answers).toEqual({...current.answers,...draft.pending});
    expect(send(draft,'아니요').answers).toEqual(current.answers);
  }
  const goal=send(current,'목표는 체지방 관리로, 장소는 야외로, 시간은 40분으로 변경해 주세요');
  expect(goal.body).toBe(current.body);
  expect(goal.pending).toEqual({goal:'체지방 관리',place:'야외',minutes:'40분'});
});

test('부분 확인 후 나머지만 다시 정정·거절하거나 확인한다',()=>{
  const draft=send({...current,suggested:'experience'},pair);
  const partial=send(draft,'장소만 맞아요');
  expect(partial.answers).toEqual({...current.answers,place:'야외'});
  expect(partial.pending).toEqual({minutes:'30분'});
  expect(partial.suggested).toBeUndefined();
  expect(send(partial,'장소만 맞아요').pending).toEqual(partial.pending);
  expect(send(partial,'골격근량은 뭔가요?').pending).toEqual(partial.pending);
  expect(send(partial,'시간은 그대로 둘게요').answers).toEqual(partial.answers);
  expect(send(partial,'시간은 그대로 둘게요').pending).toBeUndefined();
  const revised=send(partial,'30분 말고 40분으로 바꿔줘');
  expect(send(revised,'네').answers).toEqual({...partial.answers,minutes:'40분'});
  expect(send(partial,'아니요').answers).toEqual(partial.answers);
  expect(send(draft,'시간만 제외해 주세요').pending).toEqual({place:'야외'});
  expect(send(draft,'장소만 맞아요?').answers).toEqual(current.answers);
});

test('기존 대기와 건너뛰기, 종료와 보류를 존중하고 확인한 사유에만 후속 질문을 연결한다',()=>{
  const base:Session={...current,skipped:['experience'],pending:{goal:'근력 키우기'}};
  const draft=send(base,'이유는 기구 사용이 막막했어요, 장소는 공원으로 바꿔 주세요');
  expect(draft.pending).toEqual({goal:'근력 키우기',barrier:'기구 사용이 막막했어요',place:'공원'});
  const place=send(draft,'장소만 확인할게요');
  expect(nextField(resolve(place,false))).toBe('activity');
  const changed=send(place,'이유만 맞아요');
  expect(changed.pending).toEqual(base.pending);
  expect(nextField(exclude(changed,'goal'))).toBe('support');
  expect(changed.skipped).toEqual(['experience']);
  const done=send(changed,'여기까지 들을게요');
  expect(send(done,'목표만 맞아요')).toBe(done);
  const held=send(changed,'무릎이 아파요');
  expect(held.phase).toBe('held');
  expect(held.pending).toBeUndefined();
  expect(send(held,'네').answers).toEqual(changed.answers);
});

test('상충하거나 이전 값이 다른 항목은 확인 대상에서 빼고 안전한 항목만 남긴다',()=>{
  const pending=send(current,'시간은 25분으로 바꿔주세요');
  for(const q of ['장소는 야외로, 시간은 10~30분으로 바꿔주세요','장소는 야외로, 20분 말고 30분으로 바꿔줘',
    '시간은 40분으로, 장소는 야외로, 시간은 50분으로 바꿔 주세요']){
    const draft=send(pending,q);
    expect(draft.pending,q).toEqual({place:'야외'});
    expect(send(draft,'네').answers).toEqual({...current.answers,place:'야외'});
    expect(nextField(send(draft,'네'))).toBe('minutes');
  }
  for(const q of ['장소는 야외로, 장소는 공원으로 바꿔 주세요','친구 장소는 야외로, 시간은 15분으로 바꿔 주세요',
    '장소는 야외로, 시간은 30분으로 바꾸지 마세요','장소는 야외로, 시간은 30분으로 바꿔 주세요?',
    '장소는 야외로, 시간은 30분으로 바꿔 주세요. 기록하지 마세요']){
    const result=send(current,q);
    expect(result.answers,q).toEqual(current.answers);
    expect(result.pending,q).toBeUndefined();
  }
  const metric=send(current,'장소는 공원으로, 체지방률은 30%로 수정해 주세요');
  expect(metric.body).toBeNull();
  expect(metric.pending).toBeUndefined();
  expect(send(current,'장소는 야외로, 시간은 30분으로 바꾸려는데 무릎이 아파요').phase).toBe('held');
});

test('복수 정정에서 한 항목만 확인하거나 제외한 뒤 나머지 제안을 거절할 수 있다',async({page})=>{
  const calls:string[]=[];
  await page.route('**/consultation/**',route=>{calls.push(route.request().url());return route.abort();});
  await page.goto('/');
  await page.getByRole('button',{name:/체성분 상담/}).click();
  const dialog=page.getByRole('dialog');
  const panel=dialog.locator('.bc-interview');
  const click=(name:string)=>dialog.getByRole('button',{name,exact:true}).click();
  const sendText=async(text:string)=>{
    await dialog.getByRole('textbox').fill(text);
    await click('질문 보내기');
  };
  await click('운동 상담 이어가기');
  await dialog.getByLabel(/이 기기의 AI로 설명/).check();
  for(const item of ['체력 키우기','생활 속 걷기','집','20분','운동 처음'])await click(item);
  await sendText('목표는 근력 키우기로, 장소는 공원으로, 시간은 40분으로 바꿔주세요');
  await expect(panel).toContainText('기존 답변 · 20분');
  await click('장소 제안 확인');
  await click('가능 시간 제안 제외');
  await click('다시 답하기');
  for(const text of ['목표 · 체력 키우기','장소 · 공원','가능 시간 · 20분'])await expect(panel).toContainText(text);
  await sendText(pair);
  await sendText('시간만 맞아요');
  await sendText('장소는 그대로 둘게요');
  await expect(panel).toContainText('가능 시간 · 30분');
  await expect(panel).toContainText('장소 · 공원');
  await expect(panel).toContainText('전문가와 상의할 내용');
  expect(calls).toEqual([]);
});

test('복수 정정의 끝에서 부정하거나 질문하면 앞부분도 적용하지 않는다',()=>{
  for(const ending of ['바꾸지 마요','바꾸지 않을게요','바꿔도 될까요','바꿔 주세요. 아니에요','바꾸려다가 말았어요']){
    const state=send(current,'장소는 공원으로, 시간은 40분으로 '+ending);
    expect(state.pending,ending).toBeUndefined();
    expect(send(state,'네').answers).toEqual(current.answers);
  }
  expect(send(current,'장소는 공원으로, 시간은 30분으로 바꿔 줘. 오늘은 그만할래요').done).toBe(true);
  expect(send(current,'산책로, 시간은 30분으로 바꿔 주세요').pending).toEqual({place:'산책로',minutes:'30분'});
});

test('한 항목의 취소와 서로 다른 두 항목의 확인·거절을 구분한다',()=>{
  const s=send(current,pair);
  expect(send(s,'시간만 취소할게요').pending).toEqual({place:'야외'});
  expect(send(s,'장소 제안만 제외해 주세요').pending).toEqual({minutes:'30분'});
  const mixed=send(s,'장소만 맞고 시간은 그대로');
  expect(mixed.answers).toEqual({...current.answers,place:'야외'});
  expect(mixed.pending).toBeUndefined();
  for(const q of ['장소만 맞고 시간은 아직 몰라요','시간만 맞고 시간은 그대로','장소만 맞고 목표는 그대로']){
    expect(send(s,q).pending,q).toEqual(s.pending);
    expect(send(s,q).answers).toEqual(current.answers);
  }
});

test('분 단위의 시간과 목표명은 실측 정정과 분리한다',()=>{
  for(const q of ['키를 잘못 입력했어요, 운동 시간은 30분으로 바꿔 주세요','운동 시간은 30분으로, 신장은 180cm로 수정해 주세요',
    '체중은 40kg으로 바꾸고 시간은 10분으로 해줘','체지방률은 25%로, 시간은 30분으로 수정해 주세요']){
    const result=send(current,q);
    expect(result.body,q).toBeNull();
    expect(result.pending).toBeUndefined();
  }
  for(const q of ['장소는 공원으로 바꾸고, 골격근량이 뭐예요?','장소는 야외로 바꾸고 체지방률이 뭔지 알려 주세요',
    '운동 시간은 30분으로 바꾸고 키는 그대로예요','골격근량이 뭐예요? 장소는 공원으로 바꾸고 시간은 30분으로 해줘',
    '골격근량이 뭐예요? 장소는 공원으로 바꿔 주세요','골격근량이 뭐예요? 장소는 공원으로, 시간은 30분으로 바꿔 주세요',
    '체지방률이 뭐예요？ 운동 시간을 20분에서 30분으로 변경해 주세요','목표는 체지방 관리로, 시간은 10~30분으로 바꿔 주세요','목표는 체지방 관리로, 시간은 30분으로 바꿔도 될까요?']){
    expect(send(current,q).body,q).toBe(current.body);
  }
});
