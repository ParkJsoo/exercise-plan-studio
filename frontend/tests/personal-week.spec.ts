import {confirmDose,doseLimit} from '../src/studio/personal/exerciseText';
import {test,expect,type Page} from '@playwright/test';
import {initial,prepare,reply,respond,choose,type Session} from '../src/studio/bodyChat/session';
import {timeChoices} from '../src/studio/bodyChat/answerContext';
import {blockedTurn} from '../src/studio/personal/planLimits';
import {weekMember} from '../src/studio/personal/planBridge';
import {seoulDate} from '../src/studio/dates';
import {validate} from '../src/studio/personal/recordsSchema';
import {generatePlan} from '../src/studio/plan/generate';

const complete:Session={...initial,phase:'exercise',answers:{goal:'체력 키우기',activity:'생활 속 걷기',experience:'운동 처음',place:'집',
  minutes:'20분',frequency:'주 2회',weekdays:'월·금',equipment:'장비 없음'}};
const password='personal-week-example-only';
const day=seoulDate();

test('한 번에 낼 수 있는 시간만 분으로 환산하고 다른 질문이나 불분명한 답은 확정하지 않는다',()=>{
  const active:Session={...initial,phase:'exercise',answers:{goal:'체력 키우기',activity:'생활 속 걷기',place:'집'}};
  const send=(state:Session,text:string)=>reply(state,prepare(state,text));
  for(const [text,minutes] of Object.entries({'한시간':60,'한 시간':60,'1시간':60,'한 시간이요':60,'한 시간 하고싶어요':60,'1시간 할래요':60,'1시간 30분씩':90,'1시간 15분':75,
    '한 시간 반':90,'두 시간':120,'4시간':240,'45분':45,'35':35,'45분 하고 싶어요':45})){
    const session=send(active,text);
    expect(session.answers.minutes,text).toBe(minutes+'분');
    expect(session.turns.at(-1)?.question).toBe(text);
    expect(weekMember({...complete,answers:{...complete.answers,minutes:session.answers.minutes},turns:session.turns},43,day).minutes).toBe(minutes);
  }
  const edited=choose(complete,'minutes','');
  expect(send(edited,'한시간').answers.minutes).toBe('60분');
  for(const text of ['45분이나 한시간','15 5분','15 5분 가능해요','집에서 15 5분 가능해요','45분, 한 시간','1시간 60분','1시간 반은 못해요','한 시간인가요?','0','241분','4시간 반','한 시간 전에는 걸었어요']){
    expect(send(edited,text).answers.minutes,text).toBe('20분');
    expect(send(edited,text).pending?.minutes,text).toBeUndefined();
  }
  for(const text of ['한시간','45'])expect(send({...active,answers:{}},text).answers.minutes).toBeUndefined();
  const limited=send(edited,'30분까지');
  expect(limited.turns.at(-1)?.question).toBe('30분까지');
  expect(()=>weekMember(choose(limited,'minutes','60분'),43,day)).toThrow(/제한/);
  expect(send(active,'한 시간 운동하면 무릎이 아파요').phase).toBe('held');
});

test('운동 상담의 기준과 예외를 구분하고 조건이 모호하면 시간만 다시 확인한다',()=>{
  const active=choose(complete,'minutes','');
  for(const [text,value] of Object.entries({
    '한 시간. 가끔 한 시간 이상 가능해요.':'60분','평소 45분이고 가끔 90분도 가능':'45분',
    '보통 35분, 시간 되는 날에는 1시간':'35분','한 시간 반. 여유가 있을 때 두 시간도 가능해요.':'90분',
  })){
    const result=reply(active,prepare(active,text));
    expect(result.answers.minutes,text).toBe(value);
    expect(result.turns.at(-1)?.answer).toContain('평소');
    expect(weekMember(result,37,day).minutes).toBe(parseInt(value));
  }
  for(const text of ['가끔 1시간 이상 가능','1시간, 가끔 20분','평소 40분, 가끔 못 가요','퇴근하면 1시간쯤?','2시간은 아니에요']){
    const {session,retry}=respond(active,prepare(active,text));
    expect(session.answers.minutes,text).toBe('20분');
    expect(session.pending?.minutes,text).toBeUndefined();
    expect(session.turns.at(-1)?.topic,text).not.toBe('check');
    expect(retry,text).toBe('minutes');
  }
  expect(timeChoices('한 시간 15분 정도요')).toEqual(['75분']);
  expect(timeChoices('2시간 5분이나 한 시간 반')).toEqual(['125분','90분']);
  const limited='평소 30분, 가끔 45분까지 가능해요';
  const limitedTime=reply(active,prepare(active,limited));
  expect(weekMember(limitedTime,37,day).minutes).toBe(30);
  expect(()=>weekMember(choose(limitedTime,'minutes','60분'),37,day)).toThrow(/제한/);
  for(const text of ['한 시간까지만 가능해요','한시간만 가능','1시간까지만','한 시간 반까지만']){
    expect(blockedTurn(text,{}),text).toBe(true);
    expect(blockedTurn(text,{minutes:'60분'}),text).toBe(false);
    expect(blockedTurn(text,{minutes:'120분'}),text).toBe(true);
  }
  expect(blockedTurn('주 1번까지만',{})).toBe(true);
  expect(blockedTurn('주 1번까지만',{frequency:'주 2회'})).toBe(true);
  expect(blockedTurn('주 한 번까지만',{frequency:'주 1회'})).toBe(false);
  expect(blockedTurn('한 시간까지만 가능해요. 통증이 있어요',{minutes:'20분'})).toBe(true);
  const weekly=choose(complete,'frequency','');
  const counts=reply(weekly,prepare(weekly,'보통 주 3회, 가끔 주 4회도 가능해요'));
  expect(counts.pending).toEqual({frequency:'주 3회'});
  expect(counts.answers.frequency).toBe('주 2회');
});

test('숫자의 단위, 시점과 측정값 질문을 구분하고 운동 제한이 우선한다',()=>{
  const active=choose(complete,'minutes','');
  const send=(text:string)=>reply(active,prepare(active,text));
  const measured=send('검사지에 체지방률 27%라고 써 있는데 무슨 뜻인지 궁금해요');
  expect(measured.turns.at(-1)?.topic).toBe('ratio');
  expect(measured.editing).toBe('minutes');
  expect(measured.body).toBeNull();
  expect(send('체중 70kg을 잘못 적었어요').turns.at(-1)?.topic).toBe('check');
  expect(send('1시간. 가끔 2시간도 가능하지만 통증이 있어요').phase).toBe('held');
  const clock=send('저녁 6시 30분부터 7시 10분까지 가능해요.');
  expect(clock.turns.at(-1)?.answer).toContain('40분');
  expect(clock.answers.minutes).toBe('20분');
  expect(weekMember(choose(clock,'minutes','40분'),37,day).minutes).toBe(40);
  expect(()=>weekMember(choose(send('25분까지'),'minutes','40분'),37,day)).toThrow(/제한/);
  for(const field of ['activity','experience','place','weekdays'] as const){
    const current=choose(complete,field,'');
    const result=respond(current,prepare(current,'30분씩'));
    expect(result.retry).toBe(field);
    expect(result.session.answers.minutes).toBe('20분');
    expect(result.session.pending).toBeUndefined();
  }
  const history=send('지금은 매일 4000보 정도 걸어요. 예전엔 자전거를 탔는데 그만뒀어요.');
  expect(history.done).toBe(false);
  expect(history.pending).toMatchObject({activity:'지금은 매일 4000보 정도 걸어요',experience:'예전엔 자전거를 탔는데 그만뒀어요'});
  const weekly=choose(complete,'frequency','');
  const plan=prepare(weekly,'수요일과 금요일 두 번요. 3kg짜리 덤벨이 있어요.');
  expect(reply(weekly,plan).pending).toEqual({frequency:'주 2회',weekdays:'수·금',equipment:'덤벨'});
});

test('먼저 답한 운동 조건을 유지하고 긴 문장에서 평소 기준을 선택해 다음 질문으로 간다',async({page})=>{
  const click=(name:string)=>page.getByRole('button',{name,exact:true}).click();
  await page.goto('/');
  for(const name of ['운동계획 상담 바로 시작','근력 키우기','생활 속 걷기','야외'])await click(name);
  const input=page.getByLabel('운동 상담 답변');
  const text='평소에는 35분 정도요. 시간이 많이 남는 날이면 55분도 돼요.';
  await input.fill(text);
  await input.press('Enter');
  await expect(input).toHaveValue(text);
  await expect(page.getByRole('status')).toContainText('평소');
  await click('35분');
  await expect(input).toHaveValue('');
  await click('가능 시간 수정');
  await input.fill('1시간. 가끔 90분 이상 가능');
  await input.press('Enter');
  const panel=page.getByRole('region',{name:'운동 상담 내용'});
  await expect(panel).toContainText('가능 시간 · 60분');
  await expect(panel).toContainText('기본 질문 5 / 5');
  await expect(page.getByRole('log')).not.toContainText('측정값을 바꾸지');
});

test('시간 선택지 아래에서 다시 입력하고 5번 질문과 생성된 계획까지 이어진다',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  const click=(name:string)=>page.getByRole('button',{name,exact:true}).click();
  await page.goto('/');
  for(const name of ['운동계획 상담 바로 시작','체력 키우기','생활 속 걷기','집'])await click(name);
  const panel=page.getByRole('region',{name:'운동 상담 내용'});
  const input=panel.getByRole('textbox');
  await expect(input).toBeInViewport();
  await expect(panel.getByText('직접 답하기')).toBeVisible();
  await click('45분');
  await expect(panel).toContainText('가능 시간 · 45분');
  await click('가능 시간 수정');
  await click('1시간');
  await expect(panel).toContainText('가능 시간 · 60분');
  await click('가능 시간 수정');
  await input.fill('45분 또는 한시간');
  await click('질문 보내기');
  await expect(panel.getByRole('status')).toContainText('한 가지 시간');
  await expect(input).toHaveValue('45분 또는 한시간');
  await input.fill('45분 또는 한시');
  await click('45분');
  await expect(input).toHaveValue('');
  await click('가능 시간 수정');
  await input.fill('한시간');
  await input.press('Enter');
  await expect(panel).toContainText('가능 시간 · 60분');
  await expect(panel).toContainText('기본 질문 5 / 5');
  for(const name of ['운동 처음','주 2회','월','금','요일 확인','장비 없음','내 계획 만들기'])await click(name);
  await page.getByLabel('만 나이').fill('43');
  await page.getByLabel('둘 다 없어요').check();
  await click('일주일 계획 받기');
  await expect(page.getByText(/회당 최대 60분/)).toBeVisible();
});

test('운동계획 요청과 측정값 정정, 보류를 구분한다',()=>{
  for(const message of ['43세인데 혼자 할 수 있는 일주일 계획을 받을 수 있나요?','혼자 운동하고 싶어요. 어떤 운동부터 하면 되나요?','일주일 운동 계획을 짜 주세요. 첫날 걷기는 6분만 할게요.']){
    const result=reply(complete,prepare(complete,message));
    expect(result.turns.at(-1)?.answer).toContain('내 계획 만들기');
  }
  for(const message of ['무릎 통증이 있는데 계획 짜줘','운동 제한이 있어요']){
    const result=reply(complete,prepare(complete,message));
    expect(result.phase).toBe('held');
    expect(()=>weekMember(result,43,day)).toThrow();
  }
  for(const text of ['계획 수정은 어떻게 하나요?','운동계획을 수정해 주세요','저장한 계획을 바꿔 줘']){
    const plan=prepare(complete,text);
    expect(plan.revoke).toBe(false);
    expect(respond(complete,plan).retry,text).toBe('complete');
  }
  expect(prepare(complete,'계획을 바꿔 줘. 체중을 60kg으로 정정할게요').revoke).toBe(true);
  expect(blockedTurn('계획은 왜 삭제할 수 없나요?',{})).toBe(false);
  expect(blockedTurn('계획은 왜 삭제할 수 없나요? 10분까지만',{})).toBe(true);
  for(const text of ['평소 20분 가끔 30분까지 가능해요','평소 주 2회 가끔 주 3회까지 가능해요']){
    expect(blockedTurn(text,{}),text).toBe(true);
  }
  const preference=reply(complete,prepare(complete,'일주일 운동 계획을 짜 주세요. 첫날 걷기는 6분만 할게요.'));
  const updated=reply(preference,prepare(preference,'첫날 걷기는 5분만 할게요.'));
  expect(weekMember(updated,43,day).daysPerWeek).toBe(2);
  expect(prepare(complete,'체중을 60kg으로 정정할게요').revoke).toBe(true);
});

test('개인 응답으로만 계획을 만들고 누락, 제한, 손상된 계획은 거부한다',()=>{
  const m=weekMember(complete,43,day);
  expect(m.health.source).toBe('본인 응답 · 개인 계획');
  expect(()=>weekMember(complete,17,day)).toThrow();
  expect(()=>weekMember({...complete,editing:'place'},43,day)).toThrow();
  expect(()=>weekMember({...complete,answers:{...complete.answers,equipment:undefined}},43,day)).toThrow();
  expect(()=>weekMember({...complete,answers:{...complete.answers,weekdays:'월'}},43,day)).toThrow();
  const week={age:43,checkedOn:day,plan:generatePlan(m,day,1)};
  const entry={id:'test',savedAt:new Date().toISOString(),session:complete,week};
  expect(validate([entry])[0].week).toMatchObject({age:43,checkedOn:day});
  expect(()=>validate([{...entry,week:{...week,age:17}}])).toThrow();
  expect(()=>validate([{...entry,session:{...complete,phase:'held'}}])).toThrow();
});

async function exercise(page:Page){
  const button=(name:string)=>page.getByRole('button',{name,exact:true});
  const click=(name:string)=>button(name).click();
  const say=async(text:string)=>{
    await page.getByLabel('운동 상담 답변').fill(text);
    await click('질문 보내기');
  };
  await page.goto('/');
  for(const item of ['운동계획 상담 바로 시작','체력 키우기','규칙적인 운동','집','20분','맨몸 운동 경험'])await click(item);
  await say('월요일과 금요일 주 2회, 기구 없이 할게요.');
  await click('모두 맞아요');
  return {button,click,say};
}

for(const width of [390,834,1366])test(width+'px 혼자 계획을 받고 대화로 두 항목 수정 후 저장과 재열기',async({page})=>{
  await page.setViewportSize({width,height:width===834?1112:850});
  const {button,click,say}=await exercise(page);
  if(width===390)await say('43세인데 혼자 할 수 있는 일주일 계획을 받을 수 있나요?');
  else await click('내 계획 만들기');
  const panel=page.getByRole('dialog',{name:'내 운동계획'});
  await expect(panel).toBeVisible();
  await panel.getByLabel('만 나이').fill('43');
  await panel.getByLabel('있거나 잘 모르겠어요').check();
  await expect(panel.getByRole('alert')).toContainText('보류');
  await panel.getByLabel('둘 다 없어요').check();
  await click('일주일 계획 받기');
  const selected=panel.getByRole('region',{name:'선택한 회차'});
  await expect(selected).toContainText('19분 54초');
  const ask=async(text:string)=>{
    await panel.getByLabel('운동계획 질문').fill(text);
    await click('묻기');
  };
  await ask('왜 걷기가 들어갔어?');
  await expect(panel.getByRole('log')).toContainText('별도 기구가 필요 없는 기본 유산소');
  await ask('첫날 걷기 6분, 스쿼트 한 세트로 바꿔줘');
  await expect(panel.getByRole('group',{name:'변경 미리보기'})).toContainText('17분 30초');
  await expect(selected).toContainText('19분 54초');
  await click('이대로 적용');
  await expect(selected).toContainText('17분 30초');
  await click('변경 되돌리기');
  await expect(selected).toContainText('19분 54초');
  await ask('걷기 6분, 스쿼트 1세트로 바꿔 줘');
  await click('이대로 적용');
  await expect(selected).toContainText('17분 30초');
  await click('계획 저장');
  await page.getByLabel('개인 상담 비밀번호').fill(password);
  await page.getByLabel('비밀번호 확인').fill(password);
  await click('이 브라우저에 저장');
  await expect(button('저장됨')).toBeVisible();
  expect(await page.evaluate(()=>JSON.stringify(localStorage))).not.toMatch(/스쿼트|personal-week-example-only/);
  await page.reload();
  await click('내 운동');
  await page.getByLabel('개인 상담 비밀번호').fill(password);
  await click('기록 열기');
  await click('계획 열기');
  await expect(selected).toContainText('17분 30초');
  await panel.getByRole('button',{name:/2회차 ·/}).click();
  await expect(selected).toContainText('19분 54초');
  await click('둘 다 없어요 · 계획 수정하기');
  for(const phrase of ['금요일 회차가 궁금해요','운동 제한은 없어요','오늘은 10분밖에 안 돼요']){
    await ask(phrase);
    await expect(selected).toBeVisible();
    if(await button('요청 취소').isVisible())await click('요청 취소');
  }
  await ask('무릎이 아파요');
  await expect(panel.getByRole('alert')).toContainText('보류');
  await click('상담으로 돌아가기');
  await expect(panel).toHaveCount(0);
  await expect(page.getByRole('log')).toContainText('보류');
  await expect(button('내 계획 만들기')).toHaveCount(0);
});


test('계획 거절은 창을 열지 않으며 첫날 요청은 미리보기에서 선택한다',async({page})=>{
  const {say,click}=await exercise(page);
  await say('계획 안 만들래요');
  await say('계획은 만들지 말아 주세요');
  const panel=page.getByRole('dialog',{name:'내 운동계획'});
  await expect(panel).toHaveCount(0);
  await say('일주일 운동 계획을 짜 주세요. 첫날 걷기는 6분만 할게요.');
  await panel.getByLabel('만 나이').fill('43');
  await panel.getByLabel('둘 다 없어요').check();
  await click('일주일 계획 받기');
  await expect(panel.getByText('첫날 요청도 적용할까요?')).toBeVisible();
  await click('이대로 적용');
  await expect(panel.getByRole('region',{name:'선택한 회차'})).toContainText('18분 54초');
});

test('회차를 전환해도 AI 해제를 유지하고 변경 저장 후 최신 개인 계획을 다시 본다',async({page})=>{
  const {click,button}=await exercise(page);
  await page.getByLabel('이 기기의 AI로 설명과').check();
  await click('내 계획 만들기');
  const panel=page.getByRole('dialog',{name:'내 운동계획'});
  await panel.getByLabel('만 나이').fill('43');
  await panel.getByLabel('둘 다 없어요').check();
  await click('일주일 계획 받기');
  const ai=panel.getByLabel('이 기기의 AI로 설명 고르기');
  await ai.uncheck();
  await panel.getByRole('button',{name:/2회차 ·/}).click();
  await expect(ai).not.toBeChecked();
  await panel.getByRole('button',{name:/1회차 ·/}).click();
  const save=async(create=false)=>{
    await click('계획 저장');
    await page.getByLabel('개인 상담 비밀번호').fill(password);
    if(create)await page.getByLabel('비밀번호 확인').fill(password);
    await click('이 브라우저에 저장');
    await expect(button('저장됨')).toBeVisible();
  };
  await page.context().setOffline(true);
  try{await save(true);}
  finally{await page.context().setOffline(false);}
  await panel.getByLabel('운동계획 질문').fill('걷기 6분');
  await click('묻기');
  await click('이대로 적용');
  await save();
  await click('상담으로');
  await click('내 계획 열기');
  await expect(panel.getByRole('region',{name:'선택한 회차'})).toContainText('18분 54초');
  await expect(panel.getByLabel('운동계획 질문')).toHaveCount(0);
  await click('둘 다 없어요 · 계획 수정하기');
  await panel.getByLabel('운동계획 질문').fill('버드독을 다른 운동으로 바꿔 줘');
  await click('묻기');
  await click('대안 비교 열기');
  await expect(panel.getByRole('region',{name:'대안 비교'})).toBeVisible();
  await expect(panel.getByRole('button',{name:'대안 1 적용'})).toHaveCount(0);
  await expect(panel.getByRole('alert')).toContainText('전문가');
  await click('비교 닫기');
  await page.reload();
  await click('내 운동');
  await page.getByLabel('개인 상담 비밀번호').fill(password);
  await click('기록 열기');
  await expect(button('계획 열기')).toHaveCount(2);
  await button('계획 열기').last().click();
  await expect(panel.getByRole('region',{name:'선택한 회차'})).toContainText('19분 54초');
  await click('상담으로');
  const other=await page.context().newPage();
  await other.goto('/');
  await other.evaluate(()=>localStorage.removeItem('exercise-plan-studio.personal.v1'));
  await other.close();
  await click('내 계획 열기');
  await expect(panel.getByRole('alert')).toContainText('다른 창');
  await click('둘 다 없어요 · 계획 수정하기');
  await expect(button('계획 저장')).toBeEnabled();
});

test('비교 중 새 제한을 알리면 이전 후보를 적용하거나 저장할 수 없다',async({page})=>{
  const {click,button}=await exercise(page);
  await click('내 계획 만들기');
  const panel=page.getByRole('dialog',{name:'내 운동계획'});
  await panel.getByLabel('만 나이').fill('43');
  await panel.getByLabel('둘 다 없어요').check();
  await click('일주일 계획 받기');
  const input=panel.getByLabel('운동계획 질문');
  await input.fill('15분으로 줄여 줘');
  await click('묻기');
  await click('대안 비교 열기');
  await expect(button('대안 1 적용')).toBeVisible();
  await input.fill('스쿼트 하면 안 된대요');
  await click('묻기');
  await expect(panel.getByRole('alert')).toContainText('보류');
  await expect(button('대안 1 적용')).toHaveCount(0);
  await expect(button('계획 저장')).toHaveCount(0);
});

test('처리하지 못한 요청은 저장한 계획을 유지하고 제한 단서는 재검사한다',async({page})=>{
  const {button,click,say}=await exercise(page);
  await click('내 계획 만들기');
  const panel=page.getByRole('dialog',{name:'내 운동계획'});
  await panel.getByLabel('만 나이').fill('43');
  await panel.getByLabel('둘 다 없어요').check();
  await click('일주일 계획 받기');
  await click('계획 저장');
  await page.getByLabel('개인 상담 비밀번호').fill(password);
  await page.getByLabel('비밀번호 확인').fill(password);
  await click('이 브라우저에 저장');
  await expect(button('저장됨')).toBeVisible();
  await click('상담으로');
  for(const text of ['asdf','오늘 비 오지 않나요?','계획 저장은 어떻게 하나요?','계획을 지워 줘','계획은 왜 삭제할 수 없나요?','계획 수정은 어떻게 하나요?','운동계획을 수정해 주세요','저장한 계획을 바꿔 줘']){
    await say(text);
    await expect(panel).toHaveCount(0);
    await expect(page.getByRole('status')).toContainText('아직 반영하지 않았어요');
    await expect(page.getByLabel('운동 상담 답변')).toHaveValue(text);
    await click('입력 지우기');
    await expect(button('내 계획 열기')).toBeVisible();
  }
  await click('내 계획 열기');
  await expect(panel.getByRole('region',{name:'선택한 회차'})).toBeVisible();
  await click('상담으로');
  await say('10분까지만');
  await expect(button('내 계획 열기')).toHaveCount(0);
  await click('입력 지우기');
  await expect(button('내 계획 열기')).toHaveCount(0);
  await click('내 계획 만들기');
  await panel.getByLabel('만 나이').fill('43');
  await panel.getByLabel('둘 다 없어요').check();
  await click('일주일 계획 받기');
  await expect(panel.getByRole('alert')).toContainText('제한');
});

test('저장 창을 닫아도 부모 계획의 미저장 보호가 유지되고 상담을 닫으면 해제된다',async({page})=>{
  const protectedPage=()=>page.evaluate(()=>{
    const event=new Event('beforeunload',{cancelable:true});
    window.dispatchEvent(event);
    return event.defaultPrevented;
  });
  const {click}=await exercise(page);
  await click('내 계획 만들기');
  const plan=page.getByRole('dialog',{name:'내 운동계획'});
  await plan.getByLabel('만 나이').fill('43');
  await plan.getByLabel('둘 다 없어요').check();
  await click('일주일 계획 받기');
  await click('계획 저장');
  await page.getByLabel('개인 상담 비밀번호').fill(password);
  await page.getByLabel('비밀번호 확인').fill(password);
  await click('이 브라우저에 저장');
  await expect(plan.getByRole('button',{name:'저장됨'})).toBeVisible();
  await click('상담으로');
  await click('내 계획 열기');
  expect(await protectedPage()).toBe(false);
  await click('둘 다 없어요 · 계획 수정하기');
  await plan.getByLabel('운동계획 질문').fill('걷기 6분');
  await click('묻기');
  await click('이대로 적용');
  expect(await protectedPage()).toBe(true);
  for(let i=0;i<2;i++){
    await click('계획 저장');
    const save=page.getByRole('dialog',{name:'개인 계획 저장'});
    await expect(save).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(save).toHaveCount(0);
    await expect(plan).toBeVisible();
    expect(await protectedPage()).toBe(true);
  }
  page.on('dialog',dialog=>dialog.accept());
  await click('상담으로');
  await expect(plan).toHaveCount(0);
  expect(await protectedPage()).toBe(false);
  await click('상담 닫기');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(await protectedPage()).toBe(false);
});

test('상담 시작·계획 요청·이전 답변 재검사에서 증상 표현과 상충 응답을 보류한다',()=>{
  for(const text of ['운동 중 기절했어요','실신','현 기 증','눈앞이 캄캄해요','잠깐 의식을 잃었어요','정신을 잃었어요','운동 중 어지러워요','핑 돌아요',
    '의식을 몇 초간 잃었어요','의식 소실이 있었어요','운동하다가 잠깐 의식이 끊겼어요','운동 중 숨을 쉴 수 없어요']){
    for(const state of [initial,complete]){
      const question=text+' 오늘은 괜찮아요. 일주일 운동 계획을 짜 주세요';
      const next=reply(state,prepare(state,question));
      expect(next.phase,text).toBe('held');
      expect(reply(next,prepare(next,'통증 없어요')).phase).toBe('held');
      const old:Session={...complete,turns:[{topic:'exercise',question,method:'기본 안내',answer:''}]};
      expect(()=>weekMember(old,43,day)).toThrow('보류');
    }
  }
});

test('기존 계획의 다른 회차와 합산한 유산소, 세트 증가 후 짧은 휴식도 검사한다',()=>{
  const plan=generatePlan(weekMember(complete,43,day),day,1);
  expect(doseLimit(plan)).toBeUndefined();
  const row=plan.sessions[1];
  const walk=row.exercises.find(ex=>ex.kind==='aerobic')!;
  walk.minutes=20;
  row.exercises.push({...walk,minutes:1});
  expect(doseLimit(plan)).toContain('20분');
  expect(confirmDose(plan)).toBe(false);
  row.exercises.pop();
  const squat=row.exercises.find(ex=>ex.kind==='resistance')!;
  Object.assign(squat,{sets:1,restSeconds:1});
  expect(doseLimit(plan)).toBeUndefined();
  squat.sets=2;
  expect(doseLimit(plan)).toContain('45초');
  expect(confirmDose(plan)).toBe(false);
});
