import {expect,test,type Page} from '@playwright/test';

const secret='personal-test-only';
function controls(page:Page) {
  const click=(name:string|RegExp)=>page.getByRole('button',{name,exact:typeof name==='string'}).click();
  const chat=page.getByRole('dialog',{name:'체성분 상담'});
  const password=(value=secret)=>page.getByLabel('개인 상담 비밀번호').fill(value);
  const unlock=async()=>{await password();await click('기록 열기');};
  const close=async()=>{
    page.once('dialog',d=>d.accept());
    await click('상담 닫기');
    await expect(chat).toHaveCount(0);
  };
  return {click,chat,password,unlock,close};
}

test('개인 홈에서 상담 도구와 상담을 분리하고 예시 질문은 한 번만 보낸다',async({page})=>{
  const {click,chat,close}=controls(page);
  const requests:string[]=[];
  page.on('request',req=>requests.push(req.url()));
  await page.goto('/');
  await expect(page.getByRole('navigation',{name:'개인 상담'})).toBeVisible();
  await expect(page.getByRole('button',{name:'상담 시작',exact:true})).toHaveCount(0);
  expect(requests.some(url=>/\/Studio-|\/plan-model-/.test(url))).toBe(false);
  await click(/근육량 알아보기/);
  await expect(chat.getByText('골격근량이 뭔가요?',{exact:true})).toHaveCount(1);
  await expect(chat.getByRole('log')).toContainText('골격근의 추정 무게');
  await close();
  expect(requests.some(url=>/\/api\/|\/Studio-/.test(url))).toBe(false);
  await click('상담 기록');
  await expect(page.getByText('아직 저장한 기록이 없어요')).toBeVisible();
  await page.getByRole('link',{name:'상담 도구'}).click();
  await expect(page.getByRole('heading',{name:'작업 선택'})).toBeVisible();
  await page.getByRole('link',{name:'개인 상담 홈'}).click();
  await expect(page.getByRole('button',{name:'체성분 상담 시작'})).toBeVisible();
});

for(const width of [390,834,1366])test(width+'px · 결과지 건너뛰기와 직접 운동 상담, 정정 후 요약',async({page})=>{
  await page.setViewportSize({width,height:840});
  const {click,chat,close}=controls(page);
  await page.goto('/');
  await click('결과지 입력');
  await click('체성분 없이 계속');
  await expect(chat.getByRole('log')).toBeFocused();
  await click('상담 닫기');
  await click('운동계획 상담 바로 시작');
  await expect(chat).toContainText('전문가와 함께 계획');
  await expect(chat.getByRole('textbox',{name:/운동 상담 답변/})).toBeVisible();
  for(const answer of ['체력 키우기','생활 속 걷기','집','20분','운동 처음'])await click(answer);
  await chat.getByLabel('체성분 질문').fill('장소는 야외로 바꾸고 시간은 30분으로 해줘');
  await click('질문 보내기');
  await click('장소 제안 확인');
  await click('요약·저장');
  const summary=page.getByRole('dialog',{name:'상담 요약'});
  await expect(summary).toContainText('수정 중인 답변');
  await expect(summary.getByRole('button',{name:'이 브라우저에 저장'})).toHaveCount(0);
  await page.keyboard.press('Escape');
  await click('다시 답하기');
  await click('요약·저장');
  await expect(summary).toContainText('야외');
  await expect(summary).toContainText('20분');
  await expect(summary).not.toContainText('30분');
  await summary.getByLabel('장소 함께 보기').uncheck();
  await click('전문가와 함께 보기');
  const selected=page.getByRole('dialog',{name:'전문가와 함께 보기'});
  await expect(selected).toContainText('다음 단계는 전문가가 진행해요');
  await expect(selected).not.toContainText('야외');
  await expect(selected).toContainText('20분');
  expect(await selected.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  await click('요약 닫기');
  await close();
});

test('확인한 수치와 보류 상태를 선택 저장하고 잠금, 재개, 삭제한다',async({page})=>{
  const {click,chat,password,unlock,close}=controls(page);
  await page.goto('/');
  await click('결과지 입력');
  await chat.locator('input[type=date]').fill('2025-11-11');
  await chat.getByLabel('체지방률 값').fill('24');
  await chat.getByLabel(/한 측정일/).check();
  await click('확인하고 설명 보기');
  await click('운동 상담 이어가기');
  await click('근력 키우기');
  await chat.getByLabel('체성분 질문').fill('의료진이 운동을 제한했어요');
  await click('질문 보내기');
  await click('요약·저장');
  const summary=page.getByRole('dialog',{name:'상담 요약'});
  await expect(summary.getByText(/회원용 계획과 PDF에도 표시/)).toBeVisible();
  await expect(summary.getByLabel('측정일과 확인한 수치도 함께 보기')).not.toBeChecked();
  await click('전문가와 함께 보기');
  const review=page.getByRole('dialog',{name:'전문가와 함께 보기'});
  await expect(review).toContainText('운동 상담 보류');
  await expect(review).not.toContainText('24 %');
  await expect(review).not.toContainText('의료진이 운동을 제한했어요');
  await click('내 요약으로 돌아가기');
  await password();
  await page.getByLabel('비밀번호 확인').fill(secret+'x');
  await click('이 브라우저에 저장');
  await expect(page.getByRole('alert')).toContainText('일치하지 않아요');
  await page.getByLabel('비밀번호 확인').fill(secret);
  await click('이 브라우저에 저장');
  await expect(page.getByRole('status')).toContainText('저장했어요');
  await click('요약 닫기');
  await close();
  await page.reload();
  await click('내 체성분');
  await password(secret+'?');
  await click('기록 열기');
  await expect(page.getByRole('alert')).toContainText('비밀번호');
  await unlock();
  await expect(page.getByRole('article')).toContainText('24 %');
  await click('내 운동');
  await expect(page.getByText(/상담 도구 → 저장한 운동계획/)).toBeVisible();
  await expect(page.getByRole('article')).toHaveCount(0);
  await unlock();
  await expect(page.getByRole('article')).toContainText('운동 상담 보류');
  await click('상담 다시 열기');
  await expect(chat.getByRole('log')).toContainText('근력 키우기');
  await expect(chat.getByRole('button',{name:'운동 상담 이어가기'})).toHaveCount(0);
  await click('상담 닫기');
  await expect(page.getByRole('article')).toHaveCount(0);
  await click('상담 기록');
  await unlock();
  await click('기록 삭제');
  await password();
  await click('이 기록 영구 삭제');
  await expect(page.getByText('아직 저장한 기록이 없어요')).toBeVisible();
});

test('직접 고른 측정일을 비교하고 다른 단위와 다른 창에서 삭제한 정보는 표시하지 않는다',async({page,context})=>{
  const {click,chat,password,close,unlock}=controls(page);
  await page.goto('/');
  for(const day of ['2025-09-01','2025-11-11','2025-08-01']){
    const previous=day==='2025-09-01';
    await click('결과지 입력');
    await chat.locator('input[type=date]').fill(day);
    await chat.getByLabel('체지방률 값').fill(previous?'24':'25');
    if(previous)await chat.getByLabel('체중 단위').selectOption('lb');
    await chat.getByLabel('체중 값').fill(previous?'140':'65');
    if(day==='2025-08-01')await chat.getByLabel('체지방량 값').fill('70');
    await chat.getByLabel(/한 측정일/).check();
    await click('확인하고 설명 보기');
    await click('요약·저장');
    await password();
    if(day==='2025-08-01')await expect(page.getByRole('dialog',{name:'상담 요약'})).toContainText('수치가 서로 맞지');
    if(previous)await page.getByLabel('비밀번호 확인').fill(secret);
    await click('이 브라우저에 저장');
    await expect(page.getByRole('status')).toContainText('저장했어요');
    await click('요약 닫기');
    await close();
  }
  await click('내 체성분');
  await unlock();
  await page.getByText('두 측정일 비교하기').click();
  await page.getByRole('combobox',{name:'이전 측정'}).selectOption({index:1});
  await page.getByRole('combobox',{name:'이후 측정'}).selectOption({index:1});
  await expect(page.getByRole('alert')).toContainText('시간순');
  await page.getByRole('combobox',{name:'이전 측정'}).selectOption({index:2});
  await expect(page.getByRole('table')).toContainText('24 %');
  await expect(page.getByRole('table')).toContainText('25 %');
  await expect(page.getByRole('table')).not.toContainText('체중');
  await page.getByRole('combobox',{name:'이전 측정'}).selectOption({index:3});
  await expect(page.getByRole('alert')).toContainText('다시 확인');
  await expect(page.getByRole('table')).toHaveCount(0);
  const other=await context.newPage();
  await other.goto('/');
  await other.evaluate(()=>localStorage.clear());
  await expect(page.getByRole('table')).toHaveCount(0);
  await expect(page.getByRole('article')).toHaveCount(0);
});

test('메뉴 전환 직후 비밀번호 입력으로 이동한 초점을 다음 프레임에 빼앗지 않는다',async({page})=>{
  await page.goto('/');
  // A locked record is sufficient. No decryption or credentials are needed.
  await page.evaluate(()=>localStorage.setItem('exercise-plan-studio.personal.v1','locked'));
  await page.getByRole('button',{name:'내 체성분'}).click();
  const target=page.getByRole('button',{name:'내 운동',exact:true});
  await target.evaluate(async button=>{
    if(!(button instanceof HTMLButtonElement))throw Error("메뉴 버튼이 필요합니다.");
    button.click();
    await Promise.resolve();
    document.querySelector<HTMLInputElement>('input[type=password]')!.focus();
    await new Promise<void>(done=>requestAnimationFrame(()=>done()));
  });
  await expect(page.getByLabel('개인 상담 비밀번호')).toBeFocused({timeout:1000});
});
