import {test,expect,type Page} from '@playwright/test';
import {classify, explain} from '../src/studio/bodyAdvice';

async function open(page:Page) {
  await page.goto('/');
  await page.getByRole('button',{name:/체성분 상담/}).click();
  const panel=page.getByRole('dialog',{name:'체성분 상담'});
  const click=(name:string)=>panel.getByRole('button',{name,exact:true}).click();
  const ask=async(text:string)=>{
    await panel.getByLabel('체성분 질문').fill(text);
    await click('질문 보내기');
  };
  return {panel,click,ask};
}

test('측정값 없는 질문과 운동 제한은 분리한다',()=>{
  expect(classify('18이랑 25가 왜 달라요?',null)).toBe('check');
  expect(classify('체지방률이 높은데 운동해도 돼요?',null)).toBe('safety');
  expect(classify('그럼 어떻게 계산해요?',null,'fat')).toBe('ratio');
  expect(explain('fat',null)).not.toMatch(/\d/);
});

for(const width of [390,834,1366])test(width+'px · 결과 해설, 질문, 정정과 운동 여건',async({page})=>{
  await page.setViewportSize({width,height:850});
  const {panel,click,ask}=await open(page);
  await click('결과지 입력');
  await panel.locator('input[type=date]').fill('2025-11-11');
  await panel.getByLabel('체지방량 값').fill('18');
  await panel.getByLabel('체지방률 값').fill('25');
  await click('← 질문으로 돌아가기');
  await expect(panel).toContainText('확인 전');
  await click('결과지 입력');
  await expect(panel.getByLabel('체지방률 값')).toHaveValue('25');
  const confirm=async()=>{
    await panel.getByLabel(/한 측정일/).check();
    await click('확인하고 설명 보기');
  };
  await confirm();
  await expect(panel.getByRole('log')).toContainText('체지방량 18 kg');
  await ask('18이랑 25가 왜 달라요?');
  await expect(panel.getByRole('log')).toContainText('하나는 무게');
  await ask('어떻게 계산해요?');
  await expect(panel.getByRole('log')).toContainText('100을 곱해요');
  if(width===834) await page.setViewportSize({width:1112,height:834});
  await click('결과지 입력 수정');
  await panel.getByLabel('체지방률 값').fill('24');
  await confirm();
  await expect(panel.getByRole('log')).not.toContainText('25%');
  await expect(panel.getByRole('log')).toContainText('24%');
  await click('운동 상담 이어가기');
  for (const option of ['근력 키우기','생활 속 걷기','집','20분','가능 시간 수정','10분']) await click(option);
  await expect(panel.getByRole('log')).toContainText('가능 시간 · 10분');
  await ask('의료진이 운동을 제한했어요');
  await expect(panel.getByRole('log')).toContainText('담당 의료진');
  await expect(panel.getByRole('button',{name:'운동 상담 이어가기'})).toHaveCount(0);
  await click('여기까지 들을게요');
  await expect(panel.getByText('대화 이어가기')).toBeVisible();
  expect(await panel.evaluate(node=>node.scrollWidth<=node.clientWidth+1)).toBe(true);
  page.once('dialog',d=>d.accept());
  await click('상담 닫기');
  await expect(panel).toHaveCount(0);
});

test('모델은 질문만 받고 실패와 중단 후 같은 질문을 다시 보낼 수 있다',async({page})=>{
  const {panel,ask,click}=await open(page);
  const requests:string[]=[];
  await page.route('**/consultation/body-topic',async route=>{
    requests.push(route.request().postData()!);
    if(requests.length===1) return route.fulfill({json:{topic:'approve',model:'local'}});
    if(requests.length===2) return;
    return route.fulfill({json:{topic:'ratio',model:'local'}});
  });
  const text='몸에서 지방이 차지하는 비중은 어떻게 구해요?';
  await ask('골격근량은 뭔가요?');
  await panel.getByLabel('로컬 AI로 질문 분류').check();
  await ask('18이랑 25요');
  await ask(text);
  await expect(panel.getByRole('status')).toContainText('다시 보내거나');
  await click('질문 보내기');
  await expect.poll(()=>requests.length).toBe(2);
  await click('중단');
  await expect(panel.getByLabel('체성분 질문')).toHaveValue(text);
  await click('질문 보내기');
  await expect(panel.getByText('로컬 AI가 고른 설명')).toBeVisible();
  expect(requests).toEqual([text,text,text]);
  await expect(panel.getByText(text,{exact:true})).toHaveCount(1);
});

test('한글 자기소개와 타인의 정보는 AI에 보내지 않는다',async({page})=>{
  const {panel,ask}=await open(page);
  const requests:string[]=[];
  await page.route('**/consultation/body-topic',route=>{
    requests.push(route.request().postData()!);
    return route.abort();
  });
  await panel.getByLabel('로컬 AI로 질문 분류').check();
  await ask('저는 홍길동입니다 체지방량이 뭐예요?');
  await ask('김철수 씨의 체지방량이 뭐에요?');
  expect(requests).toEqual([]);
});

test('대화 정정 뒤 원본 재대조, 운동 시간만 수정하고 기존 제한과 답 유지',async({page})=>{
  const {panel,click,ask}=await open(page);
  const log=panel.getByRole('log');
  await click('결과지 입력');
  await panel.locator('input[type=date]').fill('2025-11-11');
  for(const [key,value] of [['체중','72'],['체지방량','18'],['체지방률','25']])
    await panel.getByLabel(key+' 값').fill(value);
  await panel.getByLabel(/한 측정일/).check();
  await click('확인하고 설명 보기');
  await ask('18이랑 25가 왜 달라요?');
  await expect(log).toContainText('체중 72 kg 중 지방이 18 kg');
  await ask('25%가 아니라 24%예요');
  await ask('체지방률이 뭐야?');
  await expect(panel.locator('.bc-answer').last()).not.toContainText('25%');
  await click('결과지 입력');
  await expect(panel.getByLabel(/한 측정일/)).toBeEnabled();
  await panel.getByLabel(/한 측정일/).check();
  await click('확인하고 설명 보기');
  await expect(log).toContainText('체지방률 25%');
  await ask('측정값을 잘못 읽었어요');
  await click('결과지 입력');
  await panel.getByLabel(/한 측정일/).check();
  await click('확인하고 설명 보기');
  await expect(log).not.toContainText('이전 수치 사용을 멈췄어요');
  await click('결과지 입력 수정');
  await panel.getByLabel('체지방률 값').fill('2.5');
  await panel.getByLabel(/한 측정일/).check();
  await click('확인하고 설명 보기');
  await expect(log).toContainText('서로 맞지 않을');
  await ask('운동 제한은 없어요');
  await ask('집에서 20분씩 운동하고 싶어요.');
  await expect(log).toContainText('장소 · 집');
  await ask('20분이 아니라 10분이에요');
  await expect(log).toContainText('가능 시간 · 10분');
  await ask('10분 아니고 20분이요');
  await expect(log).toContainText('가능 시간 · 20분');
  await ask('20분이 아니라 10분 가능해요');
  await expect(log).toContainText('가능 시간 · 10분');
  await ask('10분이 아니라 5분에서 30분 사이요');
  await expect(log).not.toContainText('가능 시간 · 10분');
  await ask('10분이요');
  await ask('오늘 운동을 금지했어요');
  await ask('운동 제한은 없어요');
  await expect(panel.locator('.bc-answer').nth(-2)).toContainText('담당 의료진');
  await click('결과지 입력 수정');
  await panel.getByLabel('체지방률 값').fill('25');
  await click('← 질문으로 돌아가기');
  await expect(log).toContainText('가능 시간 · 10분');
  await expect(log).toContainText('담당 의료진');
  expect(classify('운동은 안 하고 싶어요',null)).toBe('finish');
});
