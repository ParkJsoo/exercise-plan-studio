import {test,expect,type Page} from '@playwright/test';
import {initial,prepare,reply,type Session} from '../src/studio/bodyChat/session';
import {weekMember} from '../src/studio/personal/planBridge';
import {seoulDate} from '../src/studio/dates';
import {validate} from '../src/studio/personal/recordsSchema';
import {generatePlan} from '../src/studio/plan/generate';

const complete:Session={...initial,phase:'exercise',answers:{goal:'체력 키우기',activity:'생활 속 걷기',experience:'운동 처음',place:'집',
  minutes:'20분',frequency:'주 2회',weekdays:'월·금',equipment:'장비 없음'}};
const password='personal-week-example-only';
const day=seoulDate();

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
  for(const item of ['운동계획 상담 바로 시작','체력 키우기','생활 속 걷기','집','20분','운동 처음'])await click(item);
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
