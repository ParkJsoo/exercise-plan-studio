import { expect, test, type Page } from '@playwright/test';

function controls(page:Page){
  const button=(name:string)=>page.getByRole('button',{name,exact:true});
  const click=(name:string)=>button(name).click();
  const field=(name:string)=>page.getByLabel(name,{exact:true});
  const remaining=page.getByRole('button',{name:/^확정 전 확인할 회원 정보/});
  async function schedule(){
    await field('실제 나이').fill('47');
    await click('2회');
    await click('30분');
  }
  async function confirm(){
    for(const name of ['집','맨몸','의자','기본 정보와 운동 여건 확인','현재 불편한 증상 없음 확인','운동 제한 없음 확인']) await click(name);
  }
  return {button,click,field,remaining,schedule,confirm};
}

for(const width of [390,820,1440])test.describe(width+'px 계획 작성과 검토',()=>{
  const compact=width<=1100;
  test.use({viewport:{width,height:840},hasTouch:compact});

  test('검토 목록 순서대로 경험과 활동을 먼저 보충한 뒤 기본 정보는 한 번만 확인한다',async({page})=>{
    const {click,field,schedule}=controls(page);
    await page.goto('/?view=tools');
    await click('새 운동계획 만들기');
    await schedule();
    if(compact)await click('계획 준비');
    await click('운동계획 초안 만들기');
    await click('전체 계획 검토');
    const first=page.locator('.omission-row button').first();
    await expect(first).toHaveAccessibleName('운동 경험 확인하기');
    await expect(first).toBeInViewport();
    await first.press('Enter');
    await expect(field('운동 경험·수행 가능한 동작')).toBeFocused();
    await field('운동 경험·수행 가능한 동작').fill('맨몸 스쿼트 경험');
    await field('현재 활동·확인한 기능').fill('주 2회 산책');
    await click('수정 후 재검토');
    await expect(first).toHaveAccessibleName(/회원 정보 확인 필요/);
    await first.click();
    await page.getByRole('button',{name:/^오늘 회원 면담/}).click();
    await field('내용 · 기본 정보·환경').fill('집에서 맨몸 운동 가능');
    await field('확인 상태 · 기본 정보·환경').selectOption('confirmed');
    await click('수정 후 재검토');
    await expect(first).toHaveAccessibleName(/현재 증상·건강 확인 필요/);
    await first.click();
    await field('내용 · 현재 증상·건강 확인').fill('현재 불편한 증상 없음');
    await field('확인 상태 · 현재 증상·건강 확인').selectOption('confirmed');
    await field('확인 상태 · 운동 제한').selectOption('not_applicable');
    await click('수정 후 재검토');
    const approval=page.getByRole('button',{name:'확정 항목으로 이동'});
    await expect(approval).toBeInViewport();
    await approval.press('Enter');
    await expect(page.locator('#plan-approval')).toBeFocused();
    await expect(page.getByRole('button',{name:'회원용 계획 확정'})).toBeDisabled();
  });

  test('면담을 접고 계획 기간으로 넘어가도 남은 회원 정보부터 이어서 입력한다',async({page})=>{
    const {click,field,remaining,schedule,confirm}=controls(page);
    await page.goto('/?view=tools');
    await click('새 운동계획 만들기');
    await schedule();
    await page.locator('.interview-fold > summary').click();
    if(compact) await click('다음 · 계획 기간 설정');
    await field('계획 기간 (주)').fill('2');
    await expect(remaining).toContainText('확정 전 확인할 회원 정보 5개');
    await expect(remaining).toContainText('평소 활동, 운동 경험, 기본 정보·환경, 건강 상태, 운동 제한');
    await remaining.press('Enter');
    await expect(field('평소 활동 직접 기록')).toBeFocused();
    await expect(field('평소 활동 직접 기록')).toBeInViewport();
    await click('산책');
    if(compact) await click('다음 · 계획 기간 설정');
    await expect(remaining).toContainText('회원 정보 4개');
    await remaining.click();
    await expect(field('운동 경험 직접 기록')).toBeFocused();
    await click('맨몸 스쿼트 경험');
    await confirm();
    if(compact) await click('다음 · 계획 기간 설정');
    await expect(remaining).toHaveCount(0);
    await expect(field('계획 기간 (주)')).toHaveValue('2');
    await click('운동계획 초안 만들기');
    await page.getByRole('button',{name:'전체 계획 검토'}).press('Enter');
    await expect(page.locator('.review-status')).toContainText('현재 버전 검토 완료');
    await expect(page.locator('#work-review')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button',{name:'확정 항목으로 이동'})).toBeFocused();
  });

  test('면담으로 이동할 때 자동 확인하지 않고 상충 기록은 직접 편집하도록 연다',async({page})=>{
    const {button,click,field,remaining,schedule,confirm}=controls(page);
    await page.goto('/?view=tools');
    await click('새 운동계획 만들기');
    await schedule();
    await click('산책');
    await click('맨몸 스쿼트 경험');
    await confirm();
    const clear='현재 불편한 증상 없음 확인';
    await page.getByRole('button',{name:clear,pressed:true}).click();
    if(compact) await click('다음 · 계획 기간 설정');
    await expect(remaining).toContainText('회원 정보 1개');
    await remaining.press('Enter');
    const group=page.getByRole('group',{name:'현재 증상·건강 확인 면담'});
    await expect(group).toBeFocused();
    await expect(group).toBeInViewport();
    await expect(button(clear)).toHaveAttribute('aria-pressed','false');
    await click('증상 기록');
    const status=field('확인 상태 · 현재 증상·건강 확인');
    const note=field('내용 · 현재 증상·건강 확인');
    await status.selectOption('conflict');
    await note.fill('이전 기록과 현재 답변이 달라 확인 중');
    await page.locator('.member-check > summary').click();
    if(compact) await click('계획 준비');
    await expect(remaining).toContainText('건강 상태 상충');
    await remaining.click();
    await expect(status).toBeFocused();
    await expect(status).toHaveValue('conflict');
    await expect(note).toHaveValue('이전 기록과 현재 답변이 달라 확인 중');
  });

  test('기존 계획에서 회원 조건을 나중에 입력해도 원문을 유지한다',async({page})=>{
    const {click,field,remaining,schedule}=controls(page);
    await page.goto('/?view=tools');
    await click('기존 계획 검토하기');
    const source='2027-01-04\n맨몸 스쿼트 2세트 8회; 휴식 75초';
    await field('기존 계획 원문').fill(source);
    await field('계획 시작일').fill('2027-01-04');
    await expect(remaining).toContainText('회원 정보 8개');
    if(compact) await remaining.tap();
    else await remaining.click();
    await expect(field('실제 나이')).toBeFocused();
    await schedule();
    if(compact) await click('계획 준비');
    await expect(field('기존 계획 원문')).toHaveValue(source);
    await expect(field('계획 시작일')).toHaveValue('2027-01-04');
    await expect(remaining).toContainText('회원 정보 5개');
    await click('원문 읽고 확인하기');
    await expect(page.locator('.source-review pre')).toHaveText(source);
  });
});
