import { test, expect, type Page } from '@playwright/test';

async function start(page: Page) {
  await page.getByRole('button',{name:'내 결과지로 시작하기'}).click();
  await expect(page).toHaveURL(/report$/);
}

for (const [width, height] of [[1366, 900], [834, 1194], [1194, 834], [390, 844]]) {
  test(`결과지 한 건 확인·수정·종료 ${width}×${height}`, async ({ browser, baseURL }) => {
    const page = await browser.newPage({ baseURL, viewport: { width, height }, hasTouch: width < 1300 });
    const sent: string[] = [];
    page.on('request', r => { if (r.method() !== 'GET' || r.url().includes('/api/')) sent.push(r.url()); });
    await page.goto('/#exercise');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('첫 주 운동');
    await expect(page.locator('input,dialog,header')).toHaveCount(0);
    await expect(page.locator('body')).not.toContainText('270S');
    await expect(page.locator('body')).not.toContainText('119');
    await page.getByRole('button',{name:'첫 주 계획'}).click();
    await expect(page.getByRole('figure')).toContainText('11분');
    await expect(page.locator('html')).toHaveJSProperty('scrollWidth',width);
    await start(page);
    const action = page.getByRole('button', { name: /결과 해석 보기/ });
    const field = (label: string) => page.getByLabel(label, { exact: true });
    await expect(page.getByRole('checkbox')).toHaveCount(0);
    await expect(action).toBeDisabled();
    await field('측정일').fill('2025-01-05');
    await expect(action).toBeDisabled();
    for (const [label, value] of [['체중', '72.0'], ['골격근량', '28.0'], ['체지방량', '18.0']]) {
      await field(label + ' 값').fill(value);
    }
    await expect(field('체중 값')).toHaveAttribute('aria-invalid','false');
    await expect(field('체지방률 값')).toHaveCount(0);
    await expect(page.locator('output')).toHaveText('25.0%');
    await expect(page.getByRole('alert')).toHaveCount(0);
    if (width < 1300) await action.tap();
    else await action.press('Enter');
    const summary = page.locator('.summary');
    await expect(summary).toContainText('25.0 %');
    await expect(summary).toContainText('72.0 kg');
    await expect(page.locator('body')).not.toContainText('PDF 받기');
    await expect(page.locator('html')).toHaveJSProperty('scrollWidth', width);
    await page.getByText('결과지 입력 수정').click();
    await expect(summary).toHaveCount(0);
    await field('골격근량 값').fill('29.00');
    await expect(field('골격근량 값')).toHaveAttribute('data-confirmed','false');
    await action.click();
    await expect(summary).toContainText('29.00 kg');
    await page.reload();
    await expect(summary).toContainText('29.00 kg');
    await page.getByRole('button', { name: '처음으로' }).click();
    await expect(page.getByText('이어서 보기')).toHaveCount(0);
    await page.goBack();
    await expect(page).toHaveURL(/\/$/);
    await start(page);
    await expect(field('체중 값')).toHaveValue('');
    await expect(field('측정일')).toHaveValue('');
    await expect(page.locator('html')).toHaveJSProperty('scrollWidth', width);
    expect(await page.evaluate(() => localStorage.length)).toBe(0);
    expect(sent).toEqual([]);
    await page.close();
  });
}

for (const [weight, fat, percent] of [['59.1','21.5','36.4'], ['80','5','6.3'], ['72','18','25.0']]) {
  test('체지방률 자동 계산과 새로고침 '+percent,async({page})=>{
    await page.goto('/');
    await start(page);
    await page.getByLabel('체중 값').fill(weight);
    const mass=page.getByLabel('체지방량 값');
    const ratio=page.locator('output');
    await expect(ratio).toHaveText('—');
    await mass.fill(fat);
    await expect(ratio).toHaveText(percent+'%');
    await page.reload();
    await expect(ratio).toHaveText(percent+'%');
    await mass.fill('');
    await expect(ratio).toHaveText('—');
    await mass.fill(weight);
    await expect(ratio).toHaveText('—');
    await expect(mass).toHaveAccessibleDescription(/체중보다/);
  });
}

test('공백은 수치를 바꾸지 않고 한 필드 형식 오류가 다른 오류를 지우지 않는다',async({page})=>{
  await page.goto('/');
  await start(page);
  const date=page.getByLabel('측정일',{exact:true});
  await date.focus();
  await date.blur();
  await expect(date).toHaveAccessibleDescription(/측정일/);
  await date.fill('2099-01-01');
  await expect(date).toHaveAccessibleDescription(/오늘/);
  const mass=page.getByLabel('체지방량 값');
  const muscle=page.getByLabel('골격근량 값');
  const height=page.getByLabel('키 값');
  const next=page.getByRole('button',{name:'결과 해석 보기',exact:true});
  await page.getByLabel('체중 값').fill('80');
  await muscle.fill('70');
  await mass.fill('20');
  await expect(muscle).toHaveAccessibleDescription(/합이 체중/);
  await date.fill('2025-01-05');
  await expect(page.getByRole('alert')).toHaveCount(1);
  const pos=await mass.boundingBox();
  await mass.press('End');
  await mass.press('Space');
  await expect(mass).toHaveValue('20');
  await expect(muscle).toHaveAccessibleDescription(/합이 체중/);
  expect(await mass.boundingBox()).toEqual(pos);
  await expect(page.getByText(/정정 내역/)).toHaveCount(0);
  for (const raw of ['1e2','0','-1','1.','1,3','1 2','12.3456']) {
    await height.fill(raw);
    await expect(height).toHaveAttribute('aria-invalid','true');
    await expect(muscle).toHaveAccessibleDescription(/합이 체중/);
    await expect(next).toBeDisabled();
  }
  await height.fill(' 170 ');
  await expect(muscle).toHaveAccessibleDescription(/합이 체중/);
  await expect(next).toBeDisabled();
  await muscle.fill('40');
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(next).toBeEnabled();
});

async function verify(page: Page, values: Record<string,string>, day = '2025-01-05') {
  await page.getByLabel('측정일', { exact: true }).fill(day);
  for (const [label, value] of Object.entries(values)) {
    await page.getByLabel(label + ' 값').fill(value);
  }
  await page.getByText(/결과 해석 보기/).click();
}

test('같은 지면에서 관심사를 유지하고 재확인한 판의 계산과 출처만 표시한다', async ({ page }) => {
  await page.goto('/');
  const outgoing: string[] = [];
  page.on('request', request => {
    if (request.method() !== 'GET' || new URL(request.url()).origin !== new URL(page.url()).origin)
      outgoing.push(request.url());
  });
  await start(page);
  await verify(page, { 체중:'72.0', 골격근량:'28.0' });
  await page.getByText(/관심사 덧붙이기/).click();
  for (const name of ['체지방 관리','운동도 하고 싶어요','근육량 늘리기','월','금'])
    await page.getByRole('button', { name, exact:true }).click();
  await page.getByLabel('장소').selectOption('아파트');
  await page.getByLabel('한 번에').selectOption('20분');
  await page.getByRole('button', { name:/체지방량과 체지방률은/ }).click();
  const answer = page.getByRole('article');
  const edit = page.getByText('결과지 입력 수정');
  const confirm = page.getByText(/결과 해석 보기/);
  const mass = page.getByLabel('체지방량 값');
  await expect(answer).toContainText('확인값 부족');
  await expect(answer).toContainText('원본에서 체지방량 항목');
  await expect(answer.locator('.calculation,a')).toHaveCount(0);
  await edit.click();
  await expect(mass).toHaveValue('');
  await mass.fill('18.0');
  await confirm.click();
  await expect(answer).toContainText('18.0 ÷ 72.0 × 100 = 25.0%');
  await expect(answer).not.toContainText('28.0');
  await page.getByText('출처와 적용 한계').click();
  const links = answer.getByRole('link');
  await expect(links).toHaveCount(2);
  await expect(links.last()).toHaveAttribute('href','https://pubmed.ncbi.nlm.nih.gov/41718193/');
  await expect(links.last()).toHaveAttribute('rel',/noreferrer/);
  await edit.click();
  await expect(answer).toHaveCount(0);
  await mass.fill('90.0');
  await expect(confirm).toBeDisabled();
  await expect(answer).toHaveCount(0);
  await page.getByLabel('체중 값', { exact:true }).fill('59.1');
  await page.getByLabel('체지방량 값').fill('21.5');
  await confirm.click();
  await expect(answer).toContainText('21.5 ÷ 59.1 × 100 ≈ 36.4%');
  await expect(answer).toContainText('반올림');
  await expect(answer).not.toContainText('25.0');
  await expect(page.locator('.context')).toContainText('체지방 관리 · 근육량 늘리기 · 운동도 하고 싶어요 · 월·금 · 아파트 · 20분');
  await page.getByText('다른 질문 보기').click();
  await page.getByRole('button', { name:/골격근량으로/ }).press('Enter');
  await expect(answer).toContainText('28.0 kg');
  await expect(answer).toContainText('반복 횟수');
  await expect(answer).not.toContainText('36.3');
  await expect(answer.locator('a').last()).toHaveAttribute('href',/gangdong/);
  await page.getByText('다른 질문 보기').click();
  await page.getByRole('button', { name:/내장지방레벨은/ }).click();
  await expect(answer).toContainText('지원 밖');
  await expect(answer.locator('dl,.calculation')).toHaveCount(0);
  await expect(answer).not.toContainText('체지방률');
  await page.getByText('처음으로').click();
  await expect(page.locator('article,.context,.evidence')).toHaveCount(0);
  await start(page);
  await verify(page, { 골격근량:'26.0' });
  await expect(page.locator('article,.context')).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.length)).toBe(0);
  expect(outgoing).toEqual([]);
});

test('지면 교체와 설명 종료 뒤에는 질문·관심사·인용을 승계하지 않는다', async ({ page }) => {
  await page.goto('/');
  await start(page);
  await verify(page, { 골격근량:'28.0' });
  await page.getByText(/관심사 덧붙이기/).click();
  await page.getByRole('button', { name:'허벅지 근육 키우기' }).click();
  await page.getByRole('button', { name:/골격근량으로/ }).click();
  await expect(page.getByRole('article')).toContainText('28.0 kg');
  await page.getByText('결과지 입력 수정').click();
  page.once('dialog', dialog => dialog.accept());
  await page.getByLabel('결과지 선택').setInputFiles({
    name:'sheet.png', mimeType:'image/png',
    buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64'),
  });
  await expect(page.getByLabel('골격근량 값')).toHaveValue('');
  await verify(page, { 체중:'80',체지방량:'20' }, '2025-02-02');
  await expect(page.locator('article,.context,.evidence')).toHaveCount(0);
  await page.getByRole('button', { name:/체지방률 25/ }).click();
  await expect(page.getByRole('article')).toContainText('체중에서 지방이 차지하는 비율');
  await expect(page.locator('.summary .location')).toHaveCount(0);
  await expect(page.locator('.summary')).not.toContainText('28.0');
  await page.getByRole('button', { name:'처음으로' }).click();
  await expect(page.locator('article,.context,.evidence,.sheet-image')).toHaveCount(0);
  await expect(page.getByRole('button',{name:'내 결과지로 시작하기'})).toBeVisible();
});

test('한 칸을 다시 쓰는 동안만 임시 상충에서 독립 확인을 복구한다', async ({ page }) => {
  await page.goto('/');
  await start(page);
  await verify(page, { 체중:'72.0', 골격근량:'28.0', 체지방량:'18.0' });
  await page.getByRole('button', { name:/체지방량과 체지방률은/ }).click();
  await page.getByText('결과지 입력 수정').click();
  const weight = page.getByLabel('체중 값', { exact:true });
  const muscle = page.getByLabel('골격근량 값');
  const confirm = page.getByText(/결과 해석 보기/);
  await weight.selectText();
  await weight.pressSequentially('7');
  await expect(muscle).toHaveAttribute('aria-invalid','true');
  await expect(confirm).toBeDisabled();
  await weight.pressSequentially('2.00');
  await expect(page.getByLabel('체중 값')).toHaveAttribute('data-confirmed','false');
  for (const label of ['골격근량','체지방량'])
    await expect(page.getByLabel(label + ' 값')).toHaveAttribute('data-confirmed','true');
  await confirm.click();
  await expect(page.getByRole('article')).toContainText('18.0 ÷ 72.00 × 100 = 25.0%');
  await page.getByText('결과지 입력 수정').click();
  const mass = page.getByLabel('체지방량 값');
  await mass.fill('90.0');
  await mass.blur();
  await mass.fill('18.0');
  await expect(mass).toHaveAttribute('data-confirmed','false');
});

test('라우트 이동은 입력을 유지하고 원본 수정 뒤에는 이전 해석을 열지 않는다', async ({page}) => {
  await page.goto('/');
  await start(page);
  await expect(page).toHaveURL(/\/report$/);
  await verify(page, { 골격근량:'28.0' });
  await expect(page).toHaveURL(/\/analysis$/);
  await page.getByRole('button',{name:'운동 전 상담하기'}).click();
  await expect(page).toHaveURL(/\/consult$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/analysis$/);
  await page.goBack();
  const muscle = page.getByLabel('골격근량 값');
  await expect(muscle).toHaveValue('28.0');
  await page.goForward();
  await expect(page.locator('.summary')).toContainText('28.0 kg');
  await page.goBack();
  await muscle.fill('31.2');
  await page.goForward();
  await expect(page).toHaveURL(/\/report$/);
  await expect(muscle).toHaveValue('31.2');
  expect(await page.evaluate(() => JSON.stringify(history.state))).not.toContain('31.2');
  await page.reload();
  await expect(page).toHaveURL(/report$/);
  await expect(muscle).toHaveValue('31.2');
});

test('직접 접근과 초기화 후 뒤로 가기로 이전 입력과 운동안을 열 수 없다', async ({page}) => {
  for (const path of ['/plan/delivery','/plan/week','/plan/adjust','/plan/options','/plan','/consult','/analysis','/report']) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/$/);
    await expect(page.locator('.download,.week,.body-input')).toHaveCount(0);
  }
  await start(page);
  await verify(page,{체중:'78.1'});
  await page.getByText('결과지 입력 수정').click();
  page.once('dialog',d=>d.accept());
  await page.getByText('입력 초기화').click();
  await page.goBack();
  await expect(page.getByLabel('체중 값')).toHaveValue('');
  await page.reload();
  await expect(page.getByLabel('체중 값')).toHaveValue('');
  expect(await page.evaluate(()=>JSON.stringify(sessionStorage))).not.toContain('78.1');
});


test('이전 문서의 캐시가 초기화된 입력을 복원하지 않는다',async({page})=>{
  await page.goto('/');
  await start(page);
  await page.getByLabel('체중 값').fill('72');
  await page.evaluate(()=>{
    sessionStorage.removeItem('studio.session.v1');
    window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}));
  });
  await expect(page).toHaveURL(/\/$/);
  await start(page);
  await expect(page.getByLabel('체중 값')).toHaveValue('');
});
