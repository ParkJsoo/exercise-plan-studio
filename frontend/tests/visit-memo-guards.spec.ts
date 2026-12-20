import {expect,test} from '@playwright/test';

test.beforeEach(async({page})=>{
  await page.goto('/');
  await page.getByRole('button',{name:'메모로 상담 시작'}).click();
});

test('질문 앞뒤의 출입 암호와 비공유 요청은 인용하지 않고 로컬 AI에도 보내지 않는다',async({page})=>{
  const dialog=page.getByRole('dialog');
  const memo=dialog.getByLabel('회원이 한 말',{exact:true});
  let calls=0;
  await page.route('**/api/v1/consultation/*',route=>{calls++;return route.abort();});
  const ask='라켓 반납은 어디에서 하나요?';
  for(const phrase of ['출입 암호는 1234번이에요.', '도어락은 1357번이에요.', '출입 비번만 1234번이에요.', '비번은 9876이에요.', '상담용으로만 적어요.',
    '안내문에는 쓰지 않기로 해요.', '이 부분은 공유하지 마세요.']){
    for(const note of [ask+' '+phrase,phrase+' '+ask]){
      await memo.fill(note);
      await expect(dialog.getByText('원문으로 질문과 요점 채우기')).toHaveCount(0);
      await expect(dialog.getByText('답변과 확인 방법 가져오기')).toHaveCount(0);
      await dialog.getByText('AI로 안내문 작성',{exact:true}).click();
      await expect(dialog.getByRole('alert')).toContainText('내부 기록');
      await expect(memo).toHaveValue(note);
    }
  }
  expect(calls).toBe(0);
  for(const schedule of ['내일은 비번이라 운동할 시간이 있어요.', '이번 달은 비번이 3일 있어요.']){
    await memo.fill('운동 재개 계획은 어떻게 세우나요? '+schedule);
    await expect(dialog.getByText('답변과 확인 방법 가져오기')).toBeVisible();
    await expect(dialog.getByRole('alert')).toHaveCount(0);
  }
});

test('운동을 멈추라는 말이나 부은 증상에는 재개 예시와 문헌 답변을 모두 보류한다',async({page})=>{
  const dialog=page.getByRole('dialog');
  const memo=dialog.getByLabel('회원이 한 말',{exact:true});
  const ask='운동 재개 계획은 어떻게 세우나요?';
  const reply=dialog.getByText('답변과 확인 방법 가져오기');
  for(const phrase of ['운동을 당장 멈추라고 했어요.', '잠시 멈추랬어요.', '팔이 부었어요.', '손이 부은 상태예요.']){
    await memo.fill(ask+' '+phrase);
    await expect(reply).toHaveCount(0);
    await expect(dialog.getByRole('alert')).toContainText('건강·제한');
    await memo.fill(phrase+' WHO 성인 중강도 유산소 활동 시간은 몇 분인가요?');
    await dialog.getByText('이 질문의 근거 찾기').click();
    await expect(dialog.getByText('근거 다시 찾기')).toBeVisible();
    await expect(reply).toHaveCount(0);
  }
  await memo.fill(ask+' 버스가 정류장에 멈췄어요.');
  await expect(reply).toBeVisible();
});
