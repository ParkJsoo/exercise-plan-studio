import { expect, test } from '@playwright/test';

for (const width of [390,820,1320]) test.describe(width+'px 작업 시작',()=>{
  test.use({viewport:{width,height:760}});
  test('빈 초안에서 누락된 답으로 돌아가고 운동 제한을 바로 연다',async({page})=>{
    await page.goto('/?view=tools');
    const click=(name:string)=>page.getByRole('button',{name,exact:true}).click();
    await click('새 운동계획 만들기');
    await expect(page.locator('.member-section[open]')).toHaveCount(0);
    if(width<=1100) await click('다음 · 계획 기간 설정');
    await expect(page.locator('#draft-hint')).toContainText('나이, 주당 횟수, 회당 시간');
    await click('운동계획 초안 만들기');
    const age=page.getByLabel('실제 나이',{exact:true});
    await expect(age).toBeFocused();
    const error=page.locator('#draft-error');
    await expect(error).toBeInViewport();
    await age.fill('17');
    await expect(error).toContainText('회차별 기록 입력');
    await age.fill('36');
    await click('3회');
    await click('30분');
    await expect(error).toHaveCount(0);
    if(width<=1100) await click('다음 · 계획 기간 설정');
    await click('건강 상태·운동 제한 확인');
    await expect(page.locator('.member-check[open]')).toHaveCount(1);
    await expect(page.getByLabel('확인 상태 · 운동 제한',{exact:true})).toHaveValue('unknown');
    await expect(age).toHaveValue('36');
  });
  test('원문 입력 직후 날짜를 제안하고 선택해야 시작일을 바꾼다',async({page})=>{
    await page.goto('/?view=tools');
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

for(const width of [390,820,1320])test(width+'px 선택을 마치면 다음 행동만 강조하고 바로 계획 상담으로 이동한다',async({page})=>{
  await page.setViewportSize({width,height:800});
  await page.goto('/?view=tools');
  const button=(name:string)=>page.getByRole('button',{name,exact:true});
  const click=(name:string)=>button(name).click();
  const field=(name:string)=>page.getByLabel(name,{exact:true});
  await click('새 운동계획 만들기');
  await expect(page.locator('.interview-fold > summary')).toBeVisible();
  await expect(field('평소 활동 직접 기록')).toBeHidden();
  await field('실제 나이').fill('37');
  if(width<=1100)await click('다음 · 계획 기간 설정');
  await expect(button('운동계획 초안 만들기')).toHaveAccessibleDescription(/입력 필요 · 주당 횟수, 회당 시간/);
  await click('운동계획 초안 만들기');
  await expect(field('주당 가능 횟수')).toBeFocused();
  await click('3회');
  if(width<=1100)await click('다음 · 계획 기간 설정');
  await expect(button('운동계획 초안 만들기')).toHaveAccessibleDescription(/입력 필요 · 회당 시간/);
  await click('운동계획 초안 만들기');
  await expect(field('회당 가능 시간 (분)')).toBeFocused();
  await click('30분');
  await expect(field('평소 활동 직접 기록')).toBeVisible();
  await expect(button('주 2회')).toBeHidden();
  await click('산책');
  await expect(button('출퇴근 걷기')).toBeHidden();
  await click('평소 활동 다시 선택');
  await button('출퇴근 걷기').press('Enter');
  await expect(field('평소 활동 직접 기록')).toBeFocused();
  await expect(field('평소 활동 직접 기록')).toHaveValue('출퇴근 걷기');
  for(const option of ['운동 처음','집','맨몸','기본 정보와 운동 여건 확인','현재 불편한 증상 없음 확인','운동 제한 없음 확인'])await click(option);
  await expect(page.locator('.talk-examples:visible')).toHaveCount(0);
  await expect(page.locator('.setup-grid .primary:visible')).toHaveCount(1);
  if(width<=1100){
    await expect(button('다음 · 계획 기간 설정')).toBeInViewport();
    await click('다음 · 계획 기간 설정');
  }
  const create=button('운동계획 초안 만들기');
  await expect(create).toBeInViewport();
  await expect(create).toHaveAccessibleDescription(/다음 화면에서/);
  await expect(button('회차별 기록 입력')).toBeHidden();
  await expect(button('초안과 근거 미리보기')).toBeHidden();
  await create.click();
  await expect(page.locator('.workflow-steps [aria-current=step]')).toContainText('상담·검토');
  await expect(page.locator('.sheet-line').first()).toBeVisible();
});

test('기존 초안을 덮어쓰기 전에 누락 안내와 교체 경고를 함께 보여 준다',async({page})=>{
  await page.setViewportSize({width:820,height:900});
  await page.goto('/?view=tools');
  const button=(name:string)=>page.getByRole('button',{name,exact:true});
  const click=(name:string)=>button(name).click();
  await click('새 운동계획 만들기');
  const age=page.getByLabel('실제 나이',{exact:true});
  await age.fill('40');
  for(const action of ['3회','45분','맨몸','다음 · 계획 기간 설정','운동계획 초안 만들기','계획 조건','회원 정보'])await click(action);
  await age.clear();
  await click('계획 준비');
  await expect(page.locator('#draft-hint')).toContainText('나이');
  await expect(page.locator('#draft-hint')).toContainText('현재 초안을 교체');
  await click('회원 정보');
  await age.fill('17');
  await click('다음 · 계획 기간 설정');
  await expect(button('운동계획 초안 만들기')).toBeDisabled();
  await expect(page.locator('#draft-hint')).toContainText('만 18세 이상');
  await page.getByText('다른 작성 방법',{exact:true}).click();
  await expect(button('회차별 기록 입력')).toBeVisible();
  await expect(button('회차별 기록 입력')).toHaveAccessibleDescription(/현재 초안을 교체/);
  await expect(page.locator('#draft-hint')).toBeVisible();
  await click('계획 상담');
  await expect(page.locator('.sheet-line').first()).toBeVisible();
});

test('장소에 덧붙인 메모가 있으면 예시로 덮어쓰지 않는다',async({page})=>{
  await page.goto('/?view=tools');
  const button=(name:string)=>page.getByRole('button',{name,exact:true});
  await button('새 운동계획 만들기').click();
  await page.locator('.interview-fold > summary').click();
  await button('집').click();
  await button('운동 장소 다시 선택').click();
  await page.locator('.member-check > summary').click();
  const memo=page.getByLabel('내용 · 기본 정보·환경',{exact:true});
  const text='운동 장소 · 집\n합의 내용은 다음 면담에서 재확인';
  await memo.fill(text);
  await expect(button('운동 장소 다시 선택')).toHaveCount(0);
  await expect(button('헬스장')).toHaveCount(0);
  await expect(page.getByLabel('운동 장소 직접 기록')).toHaveValue(text.slice('운동 장소 · '.length));
  await expect(memo).toHaveValue(text);
});

test('면담을 직접 접은 뒤 기본 정보를 완성해도 현재 입력과 접힘을 유지한다',async({page})=>{
  await page.goto('/?view=tools');
  await page.getByRole('button',{name:'새 운동계획 만들기'}).click();
  const heading=page.locator('.interview-fold > summary');
  const activity=page.getByLabel('평소 활동 직접 기록',{exact:true});
  await heading.press('Enter');
  await activity.fill('합성 입력');
  await heading.press('Enter');
  await page.getByLabel('실제 나이',{exact:true}).fill('35');
  await page.getByLabel('주당 가능 횟수',{exact:true}).fill('2');
  const minutes=page.getByLabel('회당 가능 시간 (분)',{exact:true});
  await minutes.fill('20');
  await expect(minutes).toBeFocused();
  await expect(activity).toBeHidden();
  await heading.press('Enter');
  await expect(activity).toHaveValue('합성 입력');
});

test('두 열로 바뀌는 너비에서도 면담 이름·입력칸·예시를 읽을 수 있다',async({page})=>{
  await page.goto('/?view=tools');
  await page.getByRole('button',{name:'새 운동계획 만들기'}).click();
  await page.locator('.interview-fold > summary').click();
  for(const width of [1101,1110,1120,1200]){
    await page.setViewportSize({width,height:800});
    const group=page.getByRole('group',{name:'평소 활동',exact:true});
    await expect(group).toBeVisible();
    const field=await group.getByRole('textbox').boundingBox();
    expect(field!.width).toBeGreaterThanOrEqual(120);
    expect(await group.evaluate(el=>el.scrollWidth)).toBeLessThanOrEqual((await group.boundingBox())!.width+1);
  }
});

for (const width of [390,820,1320]) test(width+'px 원문과 체성분 입력을 보존하며 계획 준비로 복귀한다',async({page})=>{
  await page.setViewportSize({width,height:844});
  await page.goto('/?view=tools');
  const click=(name:string)=>page.getByRole('button',{name,exact:true}).click();
  await click('기존 계획 검토하기');
  const source=page.getByLabel('기존 계획 원문',{exact:true});
  await expect(source).toHaveAccessibleDescription(/YYYY-MM-DD/);
  await source.fill('2026-12-14\n걷기 15분');
  await click('선택 자료');
  await expect(source).toBeHidden();
  const weight=page.getByLabel('체중 값',{exact:true});
  await weight.fill('75.2');
  await click('계획 준비로 돌아가기');
  await expect(page.locator('#setup-prepare')).toBeFocused();
  await expect(source).toHaveValue('2026-12-14\n걷기 15분');
  await click('선택 자료');
  await expect(weight).toHaveValue('75.2');
  await expect(page.getByRole('button',{name:'확인값 사용 · 원본 제거'})).toBeDisabled();
});
