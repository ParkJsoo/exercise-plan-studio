import { expect, test } from '@playwright/test';

for (const width of [390,820,1320]) test.describe(width+'px 작업 시작',()=>{
  test.use({viewport:{width,height:760}});
  test('빈 초안에서 누락된 답으로 돌아가고 운동 제한을 바로 연다',async({page})=>{
    await page.goto('/');
    const click=(name:string)=>page.getByRole('button',{name,exact:true}).click();
    await click('케이스로 계획 만들기');
    await expect(page.locator('.member-section[open]')).toHaveCount(0);
    if(width<=1100) await click('계획 준비로 이동');
    await click('초안 구성하기');
    const age=page.getByLabel('실제 나이',{exact:true});
    await expect(age).toBeFocused();
    const error=page.locator('#draft-error');
    await expect(error).toBeInViewport();
    await age.fill('17');
    await expect(error).toContainText('직접 계획 작성');
    await age.fill('36');
    await click('3회');
    await click('30분');
    await expect(error).toHaveCount(0);
    if(width<=1100) await click('계획 준비로 이동');
    await click('건강 상태·운동 제한 확인');
    await expect(page.locator('.member-check[open]')).toHaveCount(1);
    await expect(page.getByLabel('확인 상태 · 운동 제한',{exact:true})).toHaveValue('unknown');
    await expect(age).toHaveValue('36');
  });
  test('원문 입력 직후 날짜를 제안하고 선택해야 시작일을 바꾼다',async({page})=>{
    await page.goto('/');
    await page.getByRole('button',{name:'기존 계획 검토하기'}).click();
    const source=page.getByLabel('기존 계획 원문',{exact:true});
    await expect(source).toBeFocused();
    const start=page.locator('#setup-startDate');
    const before=await start.inputValue();
    const text='2031-07-12\n걷기 20분\n2031-07-09\n걷기 15분';
    await source.fill(text);
    await expect(start).toHaveValue(before);
    await page.getByRole('button',{name:/원문에서 가장 이른 날짜로 시작 · 2031-07-09/}).click();
    await expect(start).toHaveValue('2031-07-09');
    await expect(source).toHaveValue(text);
  });
});
