import {openDraftOptions} from './memberSections';
import {test, expect} from '@playwright/test';

for (const width of [390,820,1320]) test.describe(width+'px', () => {
  test.use({viewport:{width,height:900}});
  test('계획 입력과 검토로 건너뛰고 전환 취소 후 원래 버튼으로 돌아간다', async ({page,browserName},info) => {
    // macOS WebKit defaults to skipping buttons with plain Tab.
    const tab = browserName === 'webkit' && process.platform === 'darwin' ? 'Alt+Tab' : 'Tab';
    const button = (name:string) => page.getByRole('button',{name,exact:true});
    const enter = async (name:string) => {
      await button(name).focus();
      await page.keyboard.press('Enter');
    };
    const check = async (selector:string) => {
      const panel = page.locator(selector);
      await expect(panel).toBeFocused();
      await expect(panel).toBeInViewport();
      await expect(panel).toHaveAccessibleName(/.+/);
    };
    const skip = async (name:string) => {
      await page.keyboard.press(tab);
      await expect(button(name)).toBeFocused();
      await expect(button(name)).toBeInViewport();
      await page.screenshot({path:info.outputPath(name+'.png')});
      await page.keyboard.press('Enter');
    };
    await page.goto('/?view=tools');
    await enter('새 운동계획 만들기');
    await check('#member-heading');
    if (width>1100) await skip('계획 준비로 건너뛰기');
    else await enter('계획 준비');
    await check('#setup-prepare');
    await enter('시작으로');
    await check('#task-heading');
    await enter('기존 계획 검토하기');
    const source=page.getByLabel('기존 계획 원문',{exact:true});
    await expect(source).toBeFocused();
    await expect(source).toBeInViewport();
    for (const text of ['', '2026-12-14', '주의: 확인 필요']) {
      await source.fill(text);
      await enter('원문 읽고 확인하기');
      const alert=page.getByRole('alert');
      await expect(alert).toBeInViewport();
      await expect(source).toBeFocused();
      await expect(source).toBeInViewport();
      await expect(source).toHaveValue(text);
      await expect(source).toHaveAttribute('aria-invalid','true');
      await expect(source).toHaveAccessibleDescription(await alert.innerText());
    }
    await source.fill('2026-12-14\n걷기 15분');
    await expect(page.getByRole('alert')).toHaveCount(0);
    await expect(source).not.toHaveAttribute('aria-invalid','true');
    for (const [name, invalid, valid] of [['계획 시작일','','2026-12-14'],['계획 기간 (주)','9','2']]) {
      const field=page.getByLabel(name,{exact:true});
      await field.fill(invalid);
      await enter('원문 읽고 확인하기');
      await expect(field).toBeFocused();
      await expect(field).toHaveAccessibleDescription(/시작일과 1~8주/);
      await expect(page.getByRole('alert')).toBeInViewport();
      await expect(source).not.toHaveAttribute('aria-invalid','true');
      await field.fill(valid);
      await expect(page.getByRole('alert')).toHaveCount(0);
    }
    await enter('원문 읽고 확인하기');
    await check('#work-plan');
    if (width>1100) await skip('검토 의견으로 건너뛰기');
    else await enter('검토·확정');
    await check('#work-review');
    await enter('전체 계획 검토');
    await expect(page.getByRole('button',{name:/회원 조건 확인하기.*나이/})).toBeVisible();
    await expect(page.getByRole('button',{name:/이동.*걷기 수행 설명 수정/})).toBeVisible();
    await expect(button('회원용 계획 확정')).toBeHidden();
    await enter('시작으로');
    await check('#task-heading');
    await enter('항목별로 입력');
    await check('[aria-label="상담 전환 확인"]');
    await page.keyboard.press('Escape');
    await expect(button('항목별로 입력')).toBeFocused();
    await enter('항목별로 입력');
    await enter('저장하지 않고 상담 시작');
    await page.getByLabel('방문 이유',{exact:true}).fill('합성 사례');
    await enter('다음 방문자 시작');
    const transition = page.getByRole('region',{name:'방문자 전환 확인'});
    await expect(transition).toBeFocused();
    await expect(transition).toHaveAccessibleDescription(/저장하지 않은 변경/);
    await expect(button('현재 상담 유지')).toBeInViewport();
    await page.keyboard.press(tab);
    await expect(button('닫기 전 상담 저장')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(button('다음 방문자 시작')).toBeFocused();
    await expect(page.getByLabel('방문 이유',{exact:true})).toHaveValue('합성 사례');
    await enter('시작 화면으로');
    await enter('현재 상담 유지');
    await expect(button('시작 화면으로')).toBeFocused();
    await enter('검토 준비');
    await enter('현재 상담 내용 검토');
    await expect(page.getByRole('heading',{name:'안내문 확정 전 검토'})).toBeFocused();
    await expect(button('방문자 안내문 확정')).toBeDisabled();
    await enter('시작 화면으로');
    await enter('저장하지 않고 닫기');
    await check('#task-heading');
  });
});

test('펼친 회원 정보를 유지한 채 계획으로 돌아와도 초점이 화면 안에 있다', async ({page}) => {
  await page.setViewportSize({width:1320,height:600});
  const click = (name:string) => page.getByRole('button',{name,exact:true}).click();
  await page.goto('/?view=tools');
  await click('새 운동계획 만들기');
  await openDraftOptions(page);
  await click('회차별 기록 입력');
  await page.getByText('회원 정보 확인·수정',{exact:true}).click();
  await click('시작으로');
  await click('계획 상담');
  const panel = page.locator('#work-plan');
  await expect(panel).toBeFocused();
  await expect(panel).toBeInViewport();
  await page.getByText('체성분 확인값 없음',{exact:true}).click();
  await click('자료 확인·수정');
  await expect(page.locator('#setup-body')).toBeFocused();
  await expect(page.locator('#setup-body')).toBeInViewport();
});

test('포인터로 연 전환 안내를 키보드로 취소하면 해당 버튼이 다시 선택된다', async ({page}) => {
  const button = (name:string) => page.getByRole('button',{name,exact:true});
  await page.goto('/?view=tools');
  await button('항목별로 입력').click();
  await page.getByLabel('방문 이유',{exact:true}).fill('합성 사례');
  await button('다음 방문자 시작').click();
  await page.keyboard.press('Escape');
  await expect(button('다음 방문자 시작')).toBeFocused();
});
