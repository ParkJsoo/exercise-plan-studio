import {openRecord,openSessionInfo} from './planTools';
import { openSchedule, openAlternatives } from './planTools';
import { openDraftOptions, openMemberSections } from './memberSections';
import { openStorage, storageAction, olderWorkspace } from './vaultTask';
import { caneDose, poolDose, suspensionDose, impactDose, coneWalk, inputMovement, confirmConditions } from './equipmentTask';
import { checkPrintSource } from './printComparison';
import { test, expect, type Locator, type Page } from '@playwright/test';

async function panel(page: Page, area: 'setup' | 'work', name: string) {
  await page.getByRole('navigation', { name: area === 'setup' ? '정보 입력 이동' : '작업 패널 이동', exact: true }).getByRole('button', { name, exact: true }).click();
}
async function member(page: Page, mode: 'new' | 'import') {
  await page.goto('/?view=tools');
  await page.getByRole('button', { name: mode === 'new' ? /새 운동계획 만들기/ : /기존 계획 검토하기/ }).click();
  if(mode==='import') {
    await expect(page.getByLabel('기존 계획 원문',{exact:true})).toBeVisible();
    if(await page.getByRole('navigation',{name:'정보 입력 이동'}).isVisible())await panel(page,'setup','회원 정보');
  }
  await page.getByLabel('실제 나이', { exact: true }).fill('32');
  await page.getByLabel('주당 가능 횟수', { exact: true }).fill('2');
  await page.getByLabel('회당 가능 시간 (분)', { exact: true }).fill('35');
  await openMemberSections(page,'training');
  await page.getByLabel('운동 경험·수행 가능한 동작', { exact: true }).fill('합성 동작 직접 확인');
  await page.getByLabel('현재 활동·확인한 기능', { exact: true }).fill('합성 주 2회 걷기');
  await page.getByRole('checkbox', { name: '의자', exact: true }).check();
  await openMemberSections(page,'check');
  for (const name of ['기본 정보·환경', '현재 증상·건강 확인', '운동 제한']) {
    await page.getByLabel(`확인 상태 · ${name}`, { exact: true }).selectOption(name === '기본 정보·환경' ? 'confirmed' : 'not_applicable');
    await page.getByLabel(`출처 · ${name}`, { exact: true }).fill('합성 확인 기록');
    await page.getByLabel(`확인일 · ${name}`, { exact: true }).fill('2026-12-12');
  }
  await page.getByLabel('내용 · 기본 정보·환경', { exact: true }).fill('합성 직접 확인');
  if (await page.getByRole('navigation',{name:'정보 입력 이동'}).isVisible()) await panel(page, 'setup', '계획 준비');
  await page.getByLabel('계획 시작일', { exact: true }).fill('2026-12-30');
  await page.getByLabel('계획 기간 (주)', { exact: true }).fill('2');
}
async function noOverflow(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
}
async function enterReplacementDose(card: Locator, sets: string, reps: string, rest: string) {
  await openRecord(card);
  for (const [label, value] of [['세트', sets], ['세트당 반복', reps], ['세트 사이 휴식 (초)', rest]]) {
    const field = card.getByLabel(label, { exact: true });
    await expect(field).toHaveValue('');
    await field.fill(value);
  }
}
for (const width of [360, 390, 768, 1024]) for (const mode of ['new', 'import'] as const) {
  test(`${width}px ${mode}: 패널·회전·수정·대안·재검토·확정`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await member(page, mode);
    if (mode === 'import') {
      await page.getByRole('button', { name: '원문 읽고 확인하기', exact: true }).click();
      await expect(page.getByRole('alert')).toContainText('원문');
      await page.getByLabel('기존 계획 원문', { exact: true }).fill('2026-12-30\n맨몸 스쿼트 2세트 8회; 휴식 60초');
      await page.getByRole('button', { name: '원문 읽고 확인하기', exact: true }).click();
      for (const label of ['운동 목적', '강도·척도', '부하 또는 현장 부하 결정 방법', '수행 설명', '조절·중단·재확인 조건']) {
        await page.getByLabel(label, { exact: true }).fill(label === '운동 목적' ? '하체 밀기' : '합성 확인');
      }
      await page.getByRole('checkbox', { name: /원문과 일정/ }).check();
    } else await page.getByRole('button', { name: '운동계획 초안 만들기', exact: true }).click();
    await noOverflow(page);
    await openSessionInfo(page);
    await page.getByLabel('세션 이름', { exact: true }).fill('합성 수정 세션');
    await openSchedule(page);
    await page.getByRole('button', { name: '기간', exact: true }).click();
    await panel(page, 'work', '회원 정보');
    await expect(page.getByLabel('실제 나이', { exact: true })).toHaveValue('32');
    await panel(page, 'work', '계획·대안');
    await expect(page.getByLabel('세션 이름', { exact: true })).toHaveValue('합성 수정 세션');
    await expect(page.getByRole('button', { name: '기간', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await page.setViewportSize({ width: 1280, height: 720 });
    await noOverflow(page);
    await page.setViewportSize({ width, height: 540 });
    await noOverflow(page);
    await expect(page.getByLabel('세션 이름', { exact: true })).toHaveValue('합성 수정 세션');
    const squat = page.locator('.exercise-card').filter({ has: page.getByText(/^(맨몸 스쿼트|의자 앉았다 일어나기)$/) });
    if (await squat.getAttribute('open') === null) await squat.locator('summary').click();
    await squat.getByRole('button', { name: '운동 대안 비교', exact: true }).click();
    await page.getByLabel('바꾸려는 이유', { exact: true }).fill('지지하는 동작 선택');
    await page.getByRole('button', { name: '대안 찾기', exact: true }).click();
    await page.locator('.alternative-card').first().getByRole('button', { name: '적용하고 상담 계속' }).click();
    await panel(page, 'work', '검토·확정');
    await expect(page.locator('.review-status')).toHaveText(/^확정 전 해결 [1-9]\d*건$/);
    const findings = page.locator('.review-findings');
    await expect(findings).toContainText('휴식 시간 확인 필요');
    if (mode === 'import') await expect(findings).toContainText('읽힌 계획 확인 대기');
    await findings.getByRole('button', { name: / 세트 수정$/ }).click();
    await enterReplacementDose(squat, '2', '6', '75');
    if (mode === 'import') {
      const source = page.getByRole('checkbox', { name: /원문과 일정/ });
      await expect(source).not.toBeChecked();
      await source.check();
    }
    await openSessionInfo(page);
    await page.getByLabel('세션 이름', { exact: true }).fill('합성 최종 수정');
    await panel(page, 'work', '검토·확정');
    await expect(page.getByRole('button', { name: '회원용 계획 확정', exact: true })).toBeHidden();
    await page.getByRole('button', { name: '전체 계획 검토', exact: true }).click();
    await page.getByLabel('계획 확인자', { exact: true }).fill('합성 담당자');
    await page.getByRole('checkbox', { name: /실행량·제한·부하/ }).check();
    await page.getByRole('button', { name: '회원용 계획 확정', exact: true }).click();
    await expect(page.locator('.member-output')).toContainText('합성 최종 수정');
    const edition=page.locator('.saved-versions button[aria-pressed="true"]');
    await expect(edition).toBeFocused();
    await expect(edition).toBeInViewport();
    await expect(page.getByRole('button',{name:'PDF 파일 받기',exact:true})).toBeInViewport();
    if (mode==='new' && (width===390 || width===768)) {
      const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button',{name:'PDF 파일 받기',exact:true}).click()]);
      expect(await file.failure()).toBeNull();
    }
    await noOverflow(page);
    await page.emulateMedia({ media: 'print' });
    await expect(page.locator('.member-output')).toBeVisible();
    await expect(page.locator('.studio-workspace')).toBeHidden();
  });
}

test('저장 용량 실패 후 초안 유지·재시도 및 복원', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await member(page, 'new');
  await page.getByRole('button', { name: '운동계획 초안 만들기', exact: true }).click();
  await openSessionInfo(page);
  await page.getByLabel('세션 이름', { exact: true }).fill('보존할 합성 입력');
  await page.evaluate(() => { (window as any).__setItem = Storage.prototype.setItem; Storage.prototype.setItem = () => { throw new DOMException('합성 저장 용량 초과', 'QuotaExceededError'); }; });
  await storageAction(page,'작업 저장');
  await expect(page.getByRole('alert')).toContainText('저장');
  await expect(page.locator('.save-state')).toContainText('저장하지 않은 변경');
  await expect(page.getByLabel('세션 이름', { exact: true })).toHaveValue('보존할 합성 입력');
  await page.evaluate(() => { Storage.prototype.setItem = (window as any).__setItem; });
  await storageAction(page,'작업 저장');
  await expect(page.getByRole('status')).toContainText('저장했습니다');
  await page.reload();
  await storageAction(page,'저장한 운동계획');
  await expect(page.getByLabel('세션 이름', { exact: true })).toHaveValue('보존할 합성 입력');
  await panel(page, 'work', '검토·확정');
  await expect(page.getByRole('button', { name: '회원용 계획 확정', exact: true })).toBeHidden();
});

test('확인 전 체성분 입력은 패널 간 보존하고 저장 제외·이탈 상태를 알린다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/?view=tools');
  await page.getByRole('button', { name: /새 운동계획 만들기/ }).click();
  await panel(page, 'setup', '선택 자료');
  await expect(page.getByRole('heading',{name:'선택 · 체성분 자료'})).toBeVisible();
  await expect(page.locator('.body-input')).toContainText('측정 대상자의 동의와 사용 권한');
  await page.getByLabel('체중 값', { exact: true }).fill('70.5');
  await expect(page.locator('.save-state')).toContainText('확인 전 입력은 작업 저장에 포함되지 않습니다');
  expect(await page.evaluate(() => { const event = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(event); return event.defaultPrevented; })).toBe(true);
  await panel(page, 'setup', '계획 준비');
  await panel(page, 'setup', '선택 자료');
  await expect(page.getByLabel('체중 값', { exact: true })).toHaveValue('70.5');
  await storageAction(page,'작업 저장');
  await expect(page.locator('.save-state')).toContainText('확인 전 입력');
  await page.getByRole('button', { name: '체성분 없이 계속', exact: true }).click();
  await expect(page.getByLabel('체중 값', { exact: true })).toHaveValue('');
});

test('계획 전 저장본을 불러와도 현재 확정본을 보존하고 새 계획 준비로 복구한다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await member(page, 'new');
  await storageAction(page,'작업 저장');
  await page.getByRole('button', { name: '운동계획 초안 만들기', exact: true }).click();
  await panel(page, 'work', '검토·확정');
  await page.getByRole('button', { name: '전체 계획 검토', exact: true }).click();
  await page.getByLabel('계획 확인자', { exact: true }).fill('합성 검증');
  await page.getByRole('checkbox', { name: /실행량·제한·부하/ }).check();
  await page.getByRole('button', { name: '회원용 계획 확정', exact: true }).click();
  const original = await page.locator('.member-output').innerText();
  await storageAction(page,'저장한 운동계획');
  await page.getByRole('dialog').getByRole('button',{name:/변경을 버리고 열기/}).click();
  await expect(page.getByRole('button', { name: '확정본 1', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: '회원용 확정본', exact: true }).click();
  expect(await page.locator('.member-output').innerText()).toBe(original);
  await page.getByRole('button', { name: '새 초안 준비하기', exact: true }).click();
  await expect(page.getByRole('button', { name: '운동계획 초안 만들기', exact: true })).toBeVisible();
});

test('비어있는 재활 입력 취소는 일반 계획으로 복구하고 확인된 제한은 목표변경에도 표시한다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await member(page, 'new');
  await panel(page, 'setup', '회원 정보');
  await page.getByRole('button', { name: '재활 허용 범위 입력', exact: true }).click();
  await page.getByRole('button', { name: '작성 전 허용 범위 입력 취소', exact: true }).click();
  await expect(page.getByRole('button', { name: '재활 허용 범위 입력', exact: true })).toBeVisible();
  await page.getByRole('button', { name: '재활 허용 범위 입력', exact: true }).click();
  await page.getByLabel('프로토콜·수술/상태', { exact: true }).fill('합성 제한 입력');
  await page.getByLabel('우선 목표 / 케이스', { exact: true }).selectOption('hypertrophy');
  await expect(page.getByLabel('프로토콜·수술/상태', { exact: true })).toHaveValue('합성 제한 입력');
  await expect(page.getByRole('button', { name: '작성 전 허용 범위 입력 취소', exact: true })).toHaveCount(0);
  await panel(page, 'setup', '계획 준비');
  await page.getByRole('button', { name: '운동계획 초안 만들기', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('프로토콜');
});

test('검토 의견은 숨겨진 원문과 운동 편집 위치를 연다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await member(page, 'import');
  await page.getByLabel('기존 계획 원문', { exact: true }).fill('2026-12-30\n맨몸 스쿼트 2세트 8회; 휴식 60초');
  await page.getByRole('button', { name: '원문 읽고 확인하기', exact: true }).click();
  await panel(page, 'work', '검토·확정');
  await page.getByRole('button', { name: '전체 계획 검토', exact: true }).click();
  await page.locator('.review-findings li').filter({ hasText: '읽힌 계획 확인 대기' }).getByRole('button', { name: '계획 항목 확인하기' }).click();
  await expect(page.getByRole('checkbox', { name: /원문과 일정/ })).toBeVisible();
  await page.getByRole('checkbox', { name: /원문과 일정/ }).check();
  await page.locator('.exercise-card summary').click();
  await panel(page, 'work', '검토·확정');
  const finding = page.locator('.review-findings li').filter({ hasText: '운동 실행 정보 부족' });
  await expect(finding).toContainText('맨몸 스쿼트');
  await finding.getByRole('button', { name: /맨몸 스쿼트 수행 설명 수정/ }).click();
  await expect(page.getByLabel('수행 설명', { exact: true })).toBeFocused();
});

test('선택 세션의 주차 이동과 빈 날짜를 복구하고 같은 검토 링크로 돌아간다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await member(page, 'import');
  await page.getByLabel('기존 계획 원문', { exact: true }).fill('2026-12-30\n맨몸 스쿼트 2세트 8회; 휴식 60초');
  await page.getByRole('button', { name: '원문 읽고 확인하기', exact: true }).click();
  await openSessionInfo(page);
  await page.getByLabel('세션 날짜', { exact: true }).fill('2027-01-06');
  await expect(page.getByLabel('보기 기준일', { exact: true })).toHaveValue('2027-01-06');
  await openSessionInfo(page);
  await page.getByLabel('세션 날짜', { exact: true }).fill('');
  await expect(page.getByLabel('세션 날짜', { exact: true })).toBeVisible();
  await openSessionInfo(page);
  await page.getByLabel('세션 날짜', { exact: true }).fill('2027-01-07');
  await panel(page, 'work', '검토·확정');
  await page.getByRole('button', { name: '전체 계획 검토', exact: true }).click();
  await page.locator('.review-findings li').filter({ hasText: '운동 실행 정보 부족' }).getByRole('button', { name: /수행 설명 수정$/ }).click();
  await expect(page.getByLabel('보기 기준일', { exact: true })).toHaveValue('2027-01-07');
  await expect(page.getByLabel('수행 설명', { exact: true })).toBeFocused();
});

test('다른 주차의 검토 링크도 렌더 후 해당 운동을 열고 초점을 둔다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await member(page, 'import');
  await page.getByLabel('기존 계획 원문', { exact: true }).fill('2026-12-30\n맨몸 스쿼트 2세트 8회; 휴식 60초\n2027-01-06\n맨몸 스쿼트 2세트 8회; 휴식 60초\n힙 브리지 2세트; 휴식 60초');
  await page.getByRole('button', { name: '원문 읽고 확인하기', exact: true }).click();
  await panel(page, 'work', '검토·확정');
  await page.getByRole('button', { name: '전체 계획 검토', exact: true }).click();
  const finding = page.locator('.review-findings li').filter({ hasText: '실행량 확인 필요' });
  await expect(finding).toContainText('힙 브리지');
  await expect(finding.getByRole('button')).toHaveCount(1);
  await finding.getByRole('button', { name: '2027-01-06 2회차 2번 운동 힙 브리지 세트당 반복 수정' }).press('Enter');
  await expect(page.getByLabel('보기 기준일', { exact: true })).toHaveValue('2027-01-06');
  const exercise = page.locator('.exercise-card').filter({ has: page.getByText('힙 브리지', { exact: true }) });
  const reps = exercise.getByLabel('세트당 반복', { exact: true });
  await expect(reps).toBeFocused();
  await reps.fill('8');
  await panel(page, 'work', '검토·확정');
  await expect(page.getByRole('button', { name: '회원용 계획 확정', exact: true })).toBeHidden();
  await page.getByRole('button', { name: '전체 계획 검토', exact: true }).click();
  await expect(finding).toHaveCount(0);
});

test('같은 날짜와 운동 이름을 가진 검토 항목도 회차가 맞는 입력칸으로 이동한다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await member(page, 'import');
  await page.getByLabel('기존 계획 원문', { exact: true }).fill('2026-12-30\n맨몸 스쿼트 2세트; 휴식 60초\n2026-12-30\n맨몸 스쿼트 3세트; 휴식 60초');
  await page.getByRole('button', { name: '원문 읽고 확인하기', exact: true }).click();
  await panel(page, 'work', '검토·확정');
  await page.getByRole('button', { name: '전체 계획 검토', exact: true }).click();
  await page.getByRole('button', { name: '2026-12-30 2회차 1번 운동 맨몸 스쿼트 세트당 반복 수정' }).click();
  await expect(page.getByLabel('세트', { exact: true })).toHaveValue('3');
  await expect(page.getByLabel('세트당 반복', { exact: true })).toBeFocused();
});

for (const width of [390, 768]) test(`${width}px 소도구 교체 후 누락 위치를 찾아 재검토·확정`, async ({ page }) => {
  await page.setViewportSize({ width, height: 844 });
  await member(page, 'new');
  const field = (label: string) => page.getByLabel(label, { exact: true });
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await panel(page, 'setup', '회원 정보');
  await field('메디슨볼').check();
  await field('사용 가능 · 메디슨볼 무게 (kg)').fill('1.5');
  await field('확인 상태 · 기본 정보·환경').selectOption('confirmed');
  await noOverflow(page);
  await panel(page, 'setup', '계획 준비');
  await button('운동계획 초안 만들기').click();
  const squat = page.locator('.exercise-card').filter({ hasText: '의자 앉았다 일어나기' });
  await squat.locator('summary').click();
  await squat.getByRole('button', { name: '운동 대안 비교' }).click();
  await field('바꾸려는 이유').fill('공을 드는 동작으로 비교');
  await field('바꿀 장비 (선택)').selectOption('메디슨볼');
  await button('대안 찾기').click();
  await expect(page.locator('.alternative-card')).toContainText('공 1.5 kg');
  await button('적용하고 상담 계속').click();
  await panel(page, 'work', '검토·확정');
  await page.getByRole('button', { name: /메디슨볼 스쿼트 세트 수정/ }).click();
  const card = page.locator('.exercise-card').filter({ hasText: '메디슨볼 스쿼트' });
  await expect(card.getByLabel('세트', { exact: true })).toBeFocused();
  await enterReplacementDose(card, '1', '4', '0');
  await card.getByRole('button',{name:'장비',exact:true}).click();
  await card.getByLabel('메디슨볼 무게 (kg)').fill('2');
  await panel(page, 'work', '검토·확정');
  await button('전체 계획 검토').click();
  await page.getByRole('button', { name: /메디슨볼 스쿼트 메디슨볼 무게/ }).click();
  const weight = card.getByLabel('메디슨볼 무게 (kg)');
  await expect(weight).toBeFocused();
  await weight.fill('1.5');
  await panel(page, 'work', '검토·확정');
  await button('전체 계획 검토').click();
  await field('계획 확인자').fill('합성 담당자');
  await page.getByRole('checkbox', { name: /실행량·제한·부하/ }).check();
  await button('회원용 계획 확정').click();
  await expect(page.locator('.member-output')).toContainText('공 1.5 kg');
  await noOverflow(page);
});

for (const width of [390,768]) test(width+'px 장소별 장비 등록·배정 오류 복구·재검토·출력', async({page}, info)=>{
  await page.setViewportSize({width,height:900});
  await member(page,'new');
  const field=(name:string)=>page.getByLabel(name,{exact:true});
  const button=(name:string)=>page.getByRole('button',{name,exact:true});
  await panel(page,'setup','회원 정보');
  await button('장소별 장비 관리 시작').click();
  await field('운동 장소 이름').fill('집');
  await field('등록할 장비').selectOption('벽');await button('+ 장비 등록').click();
  await button('+ 장소 추가').click();
  await field('운동 장소 이름').fill('운동센터');
  await field('등록할 장비').selectOption('벽');await button('+ 장비 등록').click();
  await field('등록할 장비').selectOption('밴드');
  await button('+ 장비 등록').click();
  await field('밴드 저항·제품 등급').fill('시험용 A');
  await field('밴드 고정 위치·방법').fill('가슴 높이 고리');
  await field('보유 수량 (개)').fill('2');
  await field('이용 상태').selectOption('received');
  await field('사용 시작일').fill('2026-12-30');
  await field('마지막 사용 가능일').fill('2027-01-09');
  await field('매주 2회차 장소').selectOption({label:'운동센터'});
  await field('확인 상태 · 기본 정보·환경').selectOption('confirmed');
  await noOverflow(page);
  await page.locator('.inventory').screenshot({path:info.outputPath('places.png')});
  await panel(page,'setup','계획 준비');
  await button('운동계획 초안 만들기').click();
  await openSchedule(page);
  await expect(page.locator('.schedule-list')).toContainText('운동센터');
  await page.locator('.schedule-list button').nth(1).click();
  await expect(page.locator('.exercise-card summary').filter({hasText:'밴드 로우'})).toContainText('시험용 A');
  await field('회차 운동 장소').selectOption({label:'집'});
  await panel(page,'work','검토·확정');
  await button('전체 계획 검토').click();
  await page.getByRole('button',{name:/밴드 로우 장소별 장비 선택 수정/}).first().click();
  const row=page.locator('.exercise-card').filter({hasText:'밴드 로우'});
  await expect(row.getByLabel('장소별 장비 선택',{exact:true})).toBeFocused();
  await field('회차 운동 장소').selectOption({label:'운동센터'});
  await row.getByLabel('사용 수량 (개)').fill('1');
  await noOverflow(page);
  await panel(page,'work','검토·확정');
  await button('전체 계획 검토').click();
  await field('계획 확인자').fill('합성 확인자');
  await page.getByRole('checkbox',{name:/실행량·제한·부하/}).check();
  await button('회원용 계획 확정').click();
  await expect(page.locator('.member-output')).toContainText('시험용 A');
  await expect(page.locator('.member-output')).toContainText('운동센터');
  await noOverflow(page);
  const file=page.waitForEvent('download');await button('PDF 파일 받기').click();
  await (await file).saveAs(info.outputPath('places.pdf'));
});

for (const width of [390,768]) test(width+'px 생활 운동 · 앉은 밀기의 의자와 등 뒤 경로를 확인하고 출력한다', async ({page},info)=>{
  await page.setViewportSize({width,height:900});
  await member(page,'new');
  const field=(name:string)=>page.getByLabel(name,{exact:true});
  const click=(name:string)=>page.getByRole('button',{name,exact:true}).click();
  await field('계획 기간 (주)').fill('1');
  await panel(page,'setup','회원 정보');
  await click('장소별 장비 관리 시작');
  await field('운동 장소 이름').fill('집');
  await page.getByRole('button',{name:/1\. 의자/}).click();
  await field('보유 수량 (개)').fill('1');
  await field('등록할 장비').selectOption('평밴드');
  await click('+ 장비 등록');
  await field('평밴드 저항·제품 등급').fill('합성 A형 약');
  await field('보유 수량 (개)').fill('1');
  await field('확인 상태 · 기본 정보·환경').selectOption('confirmed');
  await panel(page,'setup','계획 준비');
  await openDraftOptions(page);
  await click('회차별 기록 입력');
  await click('+ 세션 추가');
  await openSessionInfo(page);
  await field('세션 이름').fill('집에서 앉아 밀기');
  await field('추가할 운동').selectOption('seated-band-press');
  await expect(field('함께 필요한 지지물 · 의자').locator('option:checked')).toContainText('의자');
  await expect(page.locator('.selected-stock').first()).toHaveText('보유 1개 · 저항 합성 A형 약');
  await field('움직이지 않는 의자에서 앉은 자세 유지').selectOption('yes');
  const path=field('등받이에 걸리지 않는 등 뒤 밴드 경로');
  await path.selectOption('no');
  await field('양손 잡기와 앞으로 밀 공간').selectOption('yes');
  for(const [name,value] of Object.entries({'세트':'2','세트당 반복':'6','세트 사이 휴식 (초)':'60','강도·척도':'노력 0~10 중 3',
    '부하 또는 현장 부하 결정 방법':'확인한 평밴드 한 장 사용','준비·전환·휴식 포함 총시간 (분)':'5'}))await field(name).fill(value);
  await noOverflow(page);
  await panel(page,'work','검토·확정');
  await click('전체 계획 검토');
  await expect(page.getByText(/수행 불가 · 등받이/).first()).toBeVisible();
  await page.getByRole('button',{name:/앉은 밴드 가슴 밀기 수행 조건 수정/}).click();
  await expect(path).toBeFocused();
  await path.selectOption('yes');
  await page.locator('.allocation-fields').screenshot({path:info.outputPath('conditions.png')});
  await panel(page,'work','검토·확정');
  await click('전체 계획 검토');
  await field('계획 확인자').fill('합성 확인자');
  await page.getByRole('checkbox',{name:/실행량·제한·부하/}).check();
  await click('회원용 계획 확정');
  await expect(page.locator('.member-output')).toContainText('함께 사용 의자');
  await expect(page.locator('.member-output')).toContainText('총 5분');
  await noOverflow(page);
  const file=page.waitForEvent('download');await click('PDF 파일 받기');
  await (await file).saveAs(info.outputPath('seated.pdf'));
  await checkPrintSource(page,info.outputPath('seated.pdf'));
});

for(const width of [390,768]) test(width+'px 좌우 운동 · 빠진 유지 시간으로 이동해 수정하고 합산한다',async({page},info)=>{
  await page.setViewportSize({width,height:900});
  await member(page,'new');
  const f=(name:string)=>page.getByLabel(name,{exact:true});
  const click=(name:string)=>page.getByRole('button',{name,exact:true}).click();
  await f('계획 기간 (주)').fill('1');
  await panel(page,'setup','회원 정보');
  await click('장소별 장비 관리 시작');
  await f('운동 장소 이름').fill('집');
  await page.getByRole('button',{name:/1\. 의자/}).click();
  await f('보유 수량 (개)').fill('1');
  await f('확인 상태 · 기본 정보·환경').selectOption('confirmed');
  await panel(page,'setup','계획 준비');
  await openDraftOptions(page);
  await click('회차별 기록 입력');await click('+ 세션 추가');
  await openSessionInfo(page);
  await f('세션 이름').fill('앉아서 무릎 펴기');
  await f('추가할 운동').selectOption('seated-knee');
  await f('수행 방식').selectOption('leftFirst');
  for(const [label,value] of Object.entries({'왼쪽 세트':2,'왼쪽 세트당 반복':8,'왼쪽 매번 유지 (초)':2,
    '오른쪽 세트':1,'오른쪽 세트당 반복':6,'1회 동작 시간 (유지 제외, 초)':3,'같은 쪽 세트 사이 휴식 (초)':30,
    '준비·이동·좌우 전환 합계 (초)':15,'추가 보조 시간 합계 (초)':0})) await f(label).fill(String(value));
  for(const label of ['안정된 의자에서 앉은 자세 유지','다리를 뻗을 앞쪽 공간','추가 중량 없이 수행']) await f(label).selectOption('yes');
  await f('강도·척도').fill('노력 0~10 중 3');
  await f('부하 또는 현장 부하 결정 방법').fill('추가 무게 없이');
  await expect(page.locator('.plan-metrics')).toContainText('합계 계산 대기');
  await noOverflow(page);await panel(page,'work','검토·확정');await click('전체 계획 검토');
  await page.getByRole('button',{name:/앉은 무릎 펴기 오른쪽 실행량 수정/}).click();
  const hold=f('오른쪽 매번 유지 (초)');
  await expect(hold).toBeFocused();await hold.fill('0');
  await expect(page.locator('.side-result')).toContainText('총 2분 23초 · 22회');
  await expect(page.locator('.plan-metrics')).toContainText('2분 23초');
  await noOverflow(page);
  await page.locator('.side-dose').screenshot({path:info.outputPath('sides.png')});
  await panel(page,'work','검토·확정');await click('전체 계획 검토');
  await f('계획 확인자').fill('합성 확인자');
  await page.getByRole('checkbox',{name:/실행량·제한·부하/}).check();
  await click('회원용 계획 확정');
  await expect(page.locator('.member-output')).toContainText('오른쪽 1세트 × 6회');
  await noOverflow(page);
  const file=page.waitForEvent('download');await click('PDF 파일 받기');
  await (await file).saveAs(info.outputPath('knee.pdf'));
  await checkPrintSource(page,info.outputPath('knee.pdf'));
});

for(const width of [1440,390,768]) test(width+'px R1 화면 · 지시 대조·수정·택일·재검토·출력',async({page},info)=>{
  const imported=width===768;
  await page.setViewportSize({width,height:960});
  const f=(name:string)=>page.getByLabel(name,{exact:true});
  const click=(name:string)=>page.getByRole('button',{name,exact:true}).click();
  const move=async(area:'setup'|'work',name:string)=>{
    if(width<1100) await panel(page,area,name);
  };
  page.setDefaultTimeout(4500);
  if(width===1440) {
    await page.goto('/?view=tools'); await page.getByRole('button',{name:/새 운동계획 만들기/}).click();
    await openMemberSections(page,'training','check');
    for(const [name,value] of Object.entries({'실제 나이':'33','주당 가능 횟수':'2','회당 가능 시간 (분)':'20','운동 경험·수행 가능한 동작':'합성 직접 확인','현재 활동·확인한 기능':'합성 지시 대조','계획 시작일':'2026-12-30'}))await f(name).fill(value);
    for(const name of ['기본 정보·환경','현재 증상·건강 확인','운동 제한']){
      await f('확인 상태 · '+name).selectOption(name==='기본 정보·환경'?'confirmed':'not_applicable');
      await f('출처 · '+name).fill('합성');await f('확인일 · '+name).fill('2026-12-12');
    }
    await f('내용 · 기본 정보·환경').fill('확인');
  } else await member(page,imported?'import':'new');
  await f('계획 기간 (주)').fill('1');
  await move('setup','회원 정보');
  await f('우선 목표 / 케이스').selectOption(width===390?'strength':'rehab');
  await click('장소별 장비 관리 시작');await f('운동 장소 이름').fill('운동실');
  for(const name of ['수건','탁자','운동봉',...(width===1440?['밴드']:[])]){
    await f('등록할 장비').selectOption(name);await click('+ 장비 등록');await f('보유 수량 (개)').fill('1');
    if(name==='밴드'){
      await page.getByLabel(/밴드 저항·제품 등급/).fill('A형');
      await page.getByLabel(/밴드 고정 위치·방법/).fill('표시한 고리');
    }
  }
  await f('확인 상태 · 기본 정보·환경').selectOption('confirmed');
  await click('재활 허용 범위 입력');
  for(const [k,v] of Object.entries({'프로토콜·수술/상태':'합성 동작 확인표','프로토콜 버전':'1','담당자 지시 출처':'합성 지시서','확인한 현재 단계':'개별 확인 구간',
    '확인한 기능·동반 처치':'확인한 범위 내 수행','금지·허용 범위와 중단 조건':'지시 범위를 벗어나면 중단','다음 검토·진행 조건':'다음 변경 전 담당자와 확인','허용 범위 확인자':'합성 담당자',
    '허용 범위 확인일':'2026-12-12','담당자가 허용한 주당 세션 상한':'2','지시한 주당 구성 횟수':'1'})) await f(k).fill(v);
  const ids=['r1-slide','r1-stick',...(width===1440?['r1-in','r1-out']:[])];
  for (const [i,id] of ids.entries()){
    const n=i+1;
    await click('허용 운동 추가');
    const field=page.locator('.order-fields').nth(i);
    await f('운동 '+n).selectOption(id);
    await f('지시 구분 '+n).selectOption(i<2?'choice':'required');
    if(i<2)await f('택일 묶음 이름 '+n).fill('전방 도달');
    const g=(label:string)=>field.getByLabel(label,{exact:true});
    await g('수행 방식').selectOption('left');
    await field.locator('.side-dose .studio-field input[type=text]').fill(['왼팔 지지, 반대 손 보조 없음','서서 표시된 위치 잡기','오른쪽 고리, 팔은 몸통 옆','왼쪽 고리, 팔은 몸통 옆'][i]);
    for(const [k,v] of Object.entries({'왼쪽 세트':2,'왼쪽 세트당 반복':i===1?4:5,'왼쪽 매번 유지 (초)':1,
      '1회 동작 시간 (유지 제외, 초)':3,'같은 쪽 세트 사이 휴식 (초)':15,'준비·이동·좌우 전환 합계 (초)':10,'추가 보조 시간 합계 (초)':i===1?5:0}))await g(k).fill(String(v));
    if(i>=2){
      await f('허용 '+n+' · 밴드 저항·제품 등급').fill('A형');
      await f('허용 '+n+' · 밴드 고정 위치·방법').fill('표시한 고리');
    }
    for(const [k,v] of Object.entries({'허용 강도·척도':'노력 0~10 중 2','허용 범위·수행 지시':'확인한 표시선까지만 움직입니다.',
      '확인 부하·결정 방법':i>=2?'지정한 밴드만':'추가 무게 없음','확인 조절·중단 조건':'불편하면 중단하고 담당자와 확인합니다.'}))await f(k+' '+n).fill(v);
    await field.getByRole('checkbox').check();
  }
  await f('프로토콜 확인 상태').selectOption('confirmed');
  await noOverflow(page);
  await page.locator('.order-fields .side-dose').first().evaluate(el=>el.scrollIntoView({block:'center'}));
  await page.locator('.order-fields .side-dose').first().screenshot({path:info.outputPath('order.png')});
  await move('setup','계획 준비');
  if(imported){
    await f('기존 계획 원문').fill('2026-12-30\n탁자 위 수건 앞으로 밀기 오른쪽 3세트 8회');
    await click('원문 읽고 확인하기');
    await page.getByRole('checkbox',{name:/원문과 일정/}).check();
    await expect(page.locator('.plan-metrics')).toContainText('합계 계산 대기');
    await f('대조할 허용 지시').selectOption({index:1});
    await expect(f('세트')).toHaveValue('3');
    await expect(page.locator('.order-difference')).toContainText('수행 측 오른쪽 → 왼쪽 · 세트 3 → 2 · 반복 8 → 5');
    await page.locator('.exercise-card .order-note').screenshot({path:info.outputPath('compare.png')});
    page.once('dialog',dialog=>dialog.accept());await click('이 지시대로 운동·실행량 수정');
    await expect(page.getByRole('checkbox',{name:/원문과 일정/})).not.toBeChecked();
    await page.getByRole('checkbox',{name:/원문과 일정/}).check();
  } else await click('운동계획 초안 만들기');
  const first=page.locator('.exercise-card').first();
  await first.getByLabel('왼쪽 세트당 반복',{exact:true}).fill('8');
  await expect(first.locator('.order-difference')).toContainText('수행 측·분량·자세 확인');
  await move('work','검토·확정');await click('전체 계획 검토');
  await expect(page.locator('.review-findings')).toContainText('허용 용량·방법과 다름');
  await move('work','계획·대안');
  page.once('dialog',dialog=>dialog.accept());
  await first.getByRole('button',{name:'이 지시대로 운동·실행량 수정'}).click();
  if(imported)await page.getByRole('checkbox',{name:/원문과 일정/}).check();
  await first.getByRole('button',{name:'운동 대안 비교'}).click();
  await f('바꾸려는 이유').fill('담당자가 지정한 봉 보조로 변경');
  await click('대안 찾기');
  await expect(page.locator('.alternative-card')).toHaveCount(1);
  await noOverflow(page);await page.locator('.alternative-card').screenshot({path:info.outputPath('alternative.png')});
  await click('적용하고 상담 계속');
  if(imported){
    await expect(page.getByRole('checkbox',{name:/원문과 일정/})).not.toBeChecked();
    await expect(first).toContainText('오른쪽 3세트 8회');
    await page.getByRole('checkbox',{name:/원문과 일정/}).check();
  }
  await storageAction(page,'작업 저장');await page.reload();await storageAction(page,'저장한 운동계획');
  await move('work','검토·확정');await click('전체 계획 검토');
  await f('계획 확인자').fill('합성 검증 담당자');
  await page.getByRole('checkbox',{name:/실행량·제한·부하/}).check();
  await click('회원용 계획 확정');
  const result=page.locator('.member-output');
  for(const text of ['오른팔로 왼팔 보조','왼쪽 2세트 × 4회','지시한 주당 구성 1회'])await expect(result).toContainText(text);
  await expect(result).not.toContainText('3세트 8회');
  await expect(result).not.toContainText('수건 앞으로');
  await noOverflow(page);
  const file=page.waitForEvent('download');await click('PDF 파일 받기');
  await (await file).saveAs(info.outputPath('r1.pdf'));
  await checkPrintSource(page,info.outputPath('r1.pdf'));
});

for(const width of [390,768]) test(width+'px 지역 장비 · 검색한 대여품을 선택하고 다른 장소와 구분한다',async({page},info)=>{
  await page.setViewportSize({width,height:900});
  await member(page,'new');await panel(page,'setup','회원 정보');
  const f=(name:string)=>page.getByLabel(name,{exact:true});
  const click=(name:string)=>page.getByRole('button',{name,exact:true}).click();
  await click('장소별 장비 관리 시작');
  const search=f('장비 검색 · 한글 또는 영어');
  await search.fill('magic circle');await click('필라테스 링');
  await expect(f('등록할 장비')).toHaveValue('필라테스 링');
  await search.fill('no tool');
  await expect(page.locator('.tool-results')).toContainText('일치하는 장비가 없습니다');
  await expect(page.getByRole('button',{name:'+ 장비 등록'})).toBeDisabled();
  await search.fill('요가 링');await click('요가링');
  await expect(page.locator('.tool-note')).toContainText('Yoga ring');
  await noOverflow(page);await page.locator('.tool-picker').screenshot({path:info.outputPath('search.png')});
  await click('+ 장비 등록');
  await expect(f('이용 상태')).toHaveValue('unknown');
  await f('이용 상태').selectOption('pending');
  await f('사용 시작일').fill('2026-12-19');await f('마지막 사용 가능일').fill('2026-12-30');
  await click('입력 마침');
  await expect(page.locator('.inventory-row').last()).toContainText('수령 미확인');
  await search.fill('ankle');await click('발목 중량 커프');await click('+ 장소 추가');
  await expect(f('등록할 장비')).toHaveValue('');
  await expect(page.locator('.inventory-row')).toHaveCount(0);
  await page.getByRole('button',{name:/기본 장소 ·/}).click();
  await page.getByRole('button',{name:/2\. 요가링/}).click();
  await expect(f('마지막 사용 가능일')).toHaveValue('2026-12-30');
  await noOverflow(page);
});

for(const width of [390,768,1440]) test(width+'px 지역 동작 · 세 동작의 자세와 실행 시간을 확인하고 누락을 고쳐 확정한다',async({page},info)=>{
  await page.setViewportSize({width,height:960});page.setDefaultTimeout(4500);
  await member(page,'new');
  const f=(name:string)=>page.getByLabel(name,{exact:true});
  const click=(name:string)=>page.getByRole('button',{name,exact:true}).click();
  await f('계획 기간 (주)').fill('1');
  if(width<1100)await panel(page,'setup','회원 정보');
  await click('장소별 장비 관리 시작');await f('운동 장소 이름').fill('운동실');
  for(const tool of ['매트','폼롤러','미니짐볼','필라테스 링']){
    await f('등록할 장비').selectOption(tool);await click('+ 장비 등록');
    if(tool!=='매트')await f('이용 상태').selectOption('available');
    if(tool==='폼롤러')await f('폼롤러 길이 (cm)').fill('90');
    if(tool==='미니짐볼')await f('미니짐볼 지름 (cm)').fill('22');
    await f('보유 수량 (개)').fill('1');
  }
  await f('확인 상태 · 기본 정보·환경').selectOption('confirmed');
  if(width<1100)await panel(page,'setup','계획 준비');
  await openDraftOptions(page);
  await click('회차별 기록 입력');await click('+ 세션 추가');
  await openSessionInfo(page);
  await f('세션 이름').fill('도구를 활용한 움직임 연습');
  for (const [id,side,range,value,hold] of [
    ['roller-open','양팔 동시','양팔을 벌릴 범위','팔꿈치를 바닥에 누르지 않는 범위','10'],
    ['mini-curl','몸통','몸통을 굽히고 펼 범위','머리를 손으로 지지할 수 있는 범위','0'],
    ['circle-reach','오른쪽 다리','다리를 뒤로 뻗을 범위','골반이 기울지 않는 범위','2'],
  ]) {
    await f('추가할 운동').selectOption(id);
    const card=page.locator('.exercise-card').last();
    const field=(label:string)=>card.getByLabel(label,{exact:true});
    const reach=id==='circle-reach';
    if(reach){
      await field('수행 방식').selectOption('leftFirst');await field(range).fill('첫 번째 다리의 범위');
      page.once('dialog',d=>d.accept());await field('수행 방식').selectOption('rightFirst');
      await expect(field(range)).toHaveValue('');
    }
    await field('수행 방식').selectOption(reach?'right':'together');
    await field(range).fill(value);
    await field(side+' 세트').fill('1');await field(side+' 세트당 반복').fill('2');
    await field(side+' 매번 유지 (초)').fill(hold);
    await field('1회 동작 시간 (유지 제외, 초)').fill('5');
    await field(reach?'같은 쪽 세트 사이 휴식 (초)':'세트 사이 휴식 (초)').fill('0');
    await field(reach?'준비·이동·좌우 전환 합계 (초)':'준비·이동 합계 (초)').fill('20');
    await field('추가 보조 시간 합계 (초)').fill('0');
    await field('강도·척도').fill('노력 0~10 중 3');
    await field('부하 또는 현장 부하 결정 방법').fill('별도 중량 없이 확인한 범위 유지');
    for(const check of await card.locator('.allocation-fields select:has(option[value="yes"])').all())await check.selectOption('yes');
    if(reach)await field('손으로 짚지 않고 반대쪽 한 발로 균형 유지').selectOption('no');
    await noOverflow(page);
  }
  await expect(page.locator('.plan-metrics')).toContainText('1분 54초');
  if(width===1440){await storageAction(page,'작업 저장');await page.reload();await storageAction(page,'저장한 운동계획');}
  if(width<1100)await panel(page,'work','검토·확정');
  await click('전체 계획 검토');
  await expect(page.getByRole('button',{name:'회원용 계획 확정',exact:true})).toBeHidden();
  await page.getByRole('button',{name:/필라테스 링 들고 한 발 뒤로 뻗기 수행 조건 수정/}).click();
  const balance=f('손으로 짚지 않고 반대쪽 한 발로 균형 유지');
  await expect(balance).toBeFocused();await balance.selectOption('yes');
  await page.locator('.side-dose').last().screenshot({path:info.outputPath('reach.png')});
  if(width<1100)await panel(page,'work','검토·확정');
  await click('전체 계획 검토');await f('계획 확인자').fill('합성 담당자');
  await page.getByRole('checkbox',{name:/실행량·제한·부하/}).check();await click('회원용 계획 확정');
  for (const text of ['길이 90 cm','지름 22 cm','오른쪽 다리 1세트 × 2회','1분 54초','몸통 1세트'])await expect(page.locator('.member-output')).toContainText(text);
  await noOverflow(page);
  const file=page.waitForEvent('download');await click('PDF 파일 받기');
  await (await file).saveAs(info.outputPath('plan.pdf'));await checkPrintSource(page,info.outputPath('plan.pdf'));
});

async function beginToolPlan(page:Page,width:number){
  await page.setViewportSize({width,height:940});
  page.setDefaultTimeout(5500);
  await member(page,'new');
  const f=(name:string)=>page.getByLabel(name,{exact:true});
  const click=(name:string)=>page.getByRole('button',{name,exact:true}).click();
  const move=async(area:'work'|'setup',title:string)=>{if(width<1100)await panel(page,area,title);};
  await f('계획 기간 (주)').fill('1');await move('setup','회원 정보');
  await click('장소별 장비 관리 시작');await f('운동 장소 이름').fill('운동실');
  const add=async(name:string,count='1')=>{
    await f('장비 검색 · 한글 또는 영어').fill(name);await click(name);
    await click('+ 장비 등록');await f('이용 상태').selectOption('available');await f('보유 수량 (개)').fill(count);
  };
  const start=async(title:string)=>{
    await f('확인 상태 · 기본 정보·환경').selectOption('confirmed');await move('setup','계획 준비');
    await openDraftOptions(page);
    await click('회차별 기록 입력');await click('+ 세션 추가');await f('세션 이름').fill(title);
  };
  const review=async()=>{await move('work','검토·확정');await click('전체 계획 검토');};
  const finish=async(texts:string[],path:string)=>{
    await review();await f('계획 확인자').fill('합성 확인자');
    await page.getByRole('checkbox',{name:/실행량·제한·부하/}).check();await click('회원용 계획 확정');
    for(const text of texts)await expect(page.locator('.member-output')).toContainText(text);
    await noOverflow(page);
    const file=page.waitForEvent('download');await click('PDF 파일 받기');
    await (await file).saveAs(path);await checkPrintSource(page,path);
  };
  const exercise=async(id:string,load:string)=>{
    await f('추가할 운동').selectOption(id);
    const root=page.locator('.exercise-card').last();
    await root.getByLabel('강도·척도',{exact:true}).fill('노력 0~10 중 2');
    await root.getByLabel('부하 또는 현장 부하 결정 방법',{exact:true}).fill(load);
    return root;
  };
  return {f,click,add,start,review,finish,exercise};
}

for(const width of [390,768,1440]) test(width+'px 블록과 스트랩 · 잡는 위치 누락에서 복구하고 유지 시간과 규격을 출력한다',async({page},info)=>{
  const {f,add,start,review,finish,exercise}=await beginToolPlan(page,width);
  await add('매트');await add('요가 블록');await f('요가 블록의 넓은 면을 바닥에 놓은 높이 (cm)').fill('8');
  await add('요가 스트랩');await f('요가 스트랩 전체 길이 (cm)').fill('180');
  await start('앉은 자세와 다리 움직임');
  const block=await exercise('block-seat','확인한 블록 한 개만 사용');
  await inputMovement(block,'together','앉은 자세','다리를 교차하는 방법','오른쪽 정강이가 앞에 오게',12);
  await confirmConditions(block);
  const strap=await exercise('strap-leg','표시선을 넘겨 당기지 않기');
  await inputMovement(strap,'left','왼쪽 다리','다리를 들어 올릴 범위','반대쪽 뒤꿈치가 바닥에 닿는 범위',8);
  await confirmConditions(strap);await noOverflow(page);
  await review();await page.getByRole('button',{name:/허벅지 뒤 늘리기 스트랩 잡는 위치 수정/}).click();
  await expect(f('스트랩 잡는 위치')).toBeFocused();
  await f('스트랩 잡는 위치').fill('양쪽 파란 표시선');
  await expect(f('늘어나지 않는 스트랩을 발바닥에 걸고 양손으로 잡기')).toHaveValue('unknown');
  await confirmConditions(strap);
  await f('다리를 들어 올릴 범위').fill('반대쪽 다리가 바닥에 닿는 범위');
  await strap.getByLabel('요가 스트랩 전체 길이 (cm)').fill('180');
  await expect(f('스트랩 잡는 위치')).toHaveValue('양쪽 파란 표시선');
  await expect(f('늘어나지 않는 스트랩을 발바닥에 걸고 양손으로 잡기')).toHaveValue('unknown');
  await confirmConditions(strap);
  await strap.locator('.allocation-fields').screenshot({path:info.outputPath('strap.png')});
  if(width===1440){await storageAction(page,'작업 저장');await page.reload();await storageAction(page,'저장한 운동계획');}
  await finish(['높이 8 cm','전체 길이 180 cm','잡는 위치 양쪽 파란 표시선','매회 12초 유지','왼쪽 다리 1세트','1분 26초'],info.outputPath('yoga.pdf'));
});

for(const width of [390,768,1440]) test(width+'px 슬라이더와 커프 · 미는 발과 개당 무게를 구분하고 수량 충돌을 고친다',async({page},info)=>{
  const {f,add,start,review,finish,exercise}=await beginToolPlan(page,width);
  await page.getByRole('button',{name:/1\. 의자/}).click();await f('보유 수량 (개)').fill('1');
  await add('슬라이더');await f('슬라이더 사용 면과 바닥 재질').fill('천 면과 마루');
  await add('발목 중량 커프');await f('개당 무게 (kg)').fill('0.5');
  await add('손목 중량 커프','2');await f('개당 무게 (kg)').fill('0.25');
  await start('옆 이동과 의자 운동');
  const slider=await exercise('slider-lunge','확인한 바닥에서만 실시');
  await inputMovement(slider,'left','왼쪽 발','발을 옆으로 밀 범위','바닥 표시선까지',0);
  await confirmConditions(slider);
  const ankle=await exercise('ankle-knee','확인한 한쪽 중량 유지');
  await inputMovement(ankle,'right','오른쪽 다리','커프를 착용하고 무릎을 펼 범위','직접 확인한 높이까지',3);
  await confirmConditions(ankle);
  const wrist=await exercise('wrist-shrug','양 손목에 각각 한 개');
  await inputMovement(wrist,'together','양어깨 동시','양쪽 어깨를 올릴 범위','몸통을 세울 수 있는 범위',0);
  const amount=wrist.getByLabel('사용 수량 (개)',{exact:true});
  await amount.fill('1');await confirmConditions(wrist);await noOverflow(page);
  await review();
  await page.getByRole('button',{name:/앉아 어깨 올리기 사용 수량 수정/}).click();
  await expect(amount).toBeFocused();await amount.fill('2');
  await expect(f('두 손목에 착용한 커프의 개당 무게 일치와 체결 상태 확인')).toHaveValue('unknown');
  await confirmConditions(wrist);
  await wrist.locator('.allocation-fields').screenshot({path:info.outputPath('wrist-setup.png')});
  await finish(['왼쪽 발 1세트','천 면과 마루','오른쪽 다리 1세트','개당 0.5 kg','개당 0.25 kg','양어깨 동시 1세트','1분 15초'],info.outputPath('equipment.pdf'));
});

for(const width of [390,768,1440]) test(width+'px 손 운동 · 양손의 악력기 설정을 나누고 불가 조건을 수정한 후 출력한다',async({page},info)=>{
  const {f,add,start,review,finish,exercise}=await beginToolPlan(page,width);
  const span='악력기 시작 간격 (단계 또는 길이와 단위)', grade='악력기 사용할 저항 설정';
  for(const [gap,level] of [['4 cm','1단계'],['5 cm','2단계']]){
    await add('악력기');await f(span).fill(gap);await f(grade).fill(level);
  }
  await start('한 손씩 쥐고 풀기');
  const first=await exercise('hand-grip','왼손은 첫 단계 유지');
  await inputMovement(first,'left','왼손','손잡이를 쥘 범위','첫 표시까지',1);
  await first.getByLabel('장소별 장비 선택').selectOption({index:1});
  await confirmConditions(first);
  const second=await exercise('hand-grip','오른손은 두 번째 단계 유지');
  const g=(label:string)=>second.getByLabel(label,{exact:true});
  await inputMovement(second,'right','오른손','손잡이를 쥘 범위','두 번째 표시까지',0);
  await g('장소별 장비 선택').selectOption({index:2});
  await confirmConditions(second);
  const fit=g('두 손잡이의 시작 간격이 선택한 손에 맞음');
  page.once('dialog',d=>d.dismiss());await g('수행 방식').selectOption('left');
  await expect(g(grade)).toHaveValue('2단계');await expect(fit).toHaveValue('yes');
  await fit.selectOption('no');await noOverflow(page);await review();
  await expect(page.getByText(/수행 불가 · 두 손잡이/).first()).toBeVisible();
  await page.getByRole('button',{name:/악력기 쥐기 수행 조건 수정/}).click();
  await expect(fit).toBeFocused();await fit.selectOption('yes');
  await second.locator('.allocation-fields').screenshot({path:info.outputPath('grip.png')});
  await finish(['왼손 1세트','오른손 1세트','시작 간격 4 cm','저항 설정 1단계','시작 간격 5 cm','저항 설정 2단계','48초'],info.outputPath('grip.pdf'));
});

test('손 운동 · 장비 교체와 손 변경을 각각 승인해야 이전 설정이 지워진다',async({page})=>{
  const {f,add,start,exercise}=await beginToolPlan(page,390);
  const grade='악력기 사용할 저항 설정';
  for(const level of ['1단계','2단계']){
    await add('악력기');await f('악력기 시작 간격 (단계 또는 길이와 단위)').fill('4 cm');await f(grade).fill(level);
  }
  await f(grade).fill('5 lbs - 30 lbs');
  await expect(page.getByText(/악력기의 전체 조절 범위 대신/)).toBeVisible();
  await f(grade).fill('2단계');
  await start('악력기 바꾸기');
  const root=await exercise('hand-grip','왼손만 사용');
  const g=(label:string)=>root.getByLabel(label,{exact:true});
  await g('장소별 장비 선택').selectOption({index:1});
  await inputMovement(root,'left','왼손','손잡이를 쥘 범위','표시선',0);await confirmConditions(root);
  page.once('dialog',d=>d.dismiss());await g('장소별 장비 선택').selectOption({index:2});
  await expect(g('왼손 세트')).toHaveValue('1');await expect(g(grade)).toHaveValue('1단계');
  page.once('dialog',d=>d.accept());await g('장소별 장비 선택').selectOption({index:2});
  await expect(g(grade)).toHaveValue('2단계');
  for(const label of ['왼손 세트','손잡이를 쥘 범위','부하 또는 현장 부하 결정 방법','수행 설명','조절·중단·재확인 조건'])
    await expect(g(label)).toHaveValue('');
  await g('수행 설명').fill('왼손 지시');await g('왼손 세트').fill('1');
  page.once('dialog',d=>d.accept());await g('수행 방식').selectOption('right');
  for(const label of ['장소별 장비 선택','오른손 세트','수행 설명',grade])await expect(g(label)).toHaveValue('');
});

test('손 운동 · 이름 변경을 취소하면 보존하고 복원 후 다른 손에 이전 지시를 적용하지 않는다',async({page})=>{
  const {f,add,start,exercise}=await beginToolPlan(page,390);
  await add('악력기');await f('악력기 시작 간격 (단계 또는 길이와 단위)').fill('4 cm');
  await f('악력기 사용할 저항 설정').fill('1단계');await start('손 바꾸기');
  const root=await exercise('hand-grip','왼손 부하');
  const g=(label:string)=>root.getByLabel(label,{exact:true});
  await g('수행 방식').selectOption('left');await g('수행 설명').fill('왼손 설명');
  const name=g('운동 이름'),before=await name.inputValue();
  page.once('dialog',d=>d.dismiss());await name.fill(before.slice(0,-1));
  await expect(name).toHaveValue(before);await expect(g('수행 설명')).toHaveValue('왼손 설명');
  page.once('dialog',d=>d.accept());await name.fill(before.slice(0,-1));
  await name.fill(before);await g('수행 방식').selectOption('right');
  for(const label of ['강도·척도','수행 설명','부하 또는 현장 부하 결정 방법','장소별 장비 선택'])
    await expect(g(label)).toHaveValue('');
});

for(const width of [390,768,1440]) test(width+'px 현장 균형 · 난간과 지도자 입회, 콘 간격 충돌을 수정해 확정한다',async({page},info)=>{
  const {f,add,start,review,finish,exercise}=await beginToolPlan(page,width);
  await add('난간');await add('밸런스 패드');
  for (const [label,n] of [['가로','50'],['세로','40'],['두께','6']])await f('패드 '+label+' (cm)').fill(n);
  await add('표시 콘','2');await start('균형과 방향 전환');
  const pad=await exercise('pad-stand','확인한 패드와 고정 난간 사용');
  await inputMovement(pad,'together','양발 서기','패드 위 두 발 간격','골반 너비',8);
  await confirmConditions(pad);
  const coach='매번 현장 지도자가 곁에서 보조 가능';
  const guard=pad.getByLabel(coach);
  await guard.selectOption('no');await review();
  await expect(page.getByText(/수행 불가 · 매번 현장 지도자/).first()).toBeVisible();
  await page.getByRole('button',{name:/패드 양발 서기 수행 조건 수정/}).click();
  await expect(guard).toBeFocused();await guard.selectOption('yes');
  await openSessionInfo(page);
  await f('세션 날짜').fill('2026-12-31');await expect(guard).toHaveValue('unknown');
  await confirmConditions(pad);
  const walk=await exercise('cone-walk','합의한 보행 속도로 실시');
  await coneWalk(walk);
  const length=walk.getByLabel('양끝 여유 포함 사용 가능 길이 (m)',{exact:true});
  await length.fill('4.5');await confirmConditions(walk);
  await review();await page.getByRole('button',{name:/왕복 걷기 양끝 여유 포함 사용 가능 길이/}).click();
  await expect(length).toBeFocused();await length.fill('8');
  await expect(walk.getByLabel(coach)).toHaveValue('unknown');await confirmConditions(walk);
  await noOverflow(page);await walk.locator('.side-dose').screenshot({path:info.outputPath('course.png')});
  await finish(['지도자 입회 필수','가로 50 × 세로 40 cm','두께 6 cm','함께 사용 난간','매회 8초 유지','콘 간격 4.5 m','사용 공간 길이 8 m','2왕복','1분 30초'],info.outputPath('balance.pdf'));
});

for(const width of [390,768,1440]) test(width+'px 투척과 착지 · 바닥 사용 불가와 착지 정지 누락을 고쳐 확정한다',async({page},info)=>{
  const {add,f,start,exercise,review,finish}=await beginToolPlan(page,width);
  await add('무반발 슬램볼');await f('개당 무게 (kg)').fill('2.5');
  await start('공 제어와 양발 착지');
  const slam=await exercise('floor-slam','선택한 공 한 개만 사용');
  await impactDose(slam,'slam');await confirmConditions(slam);
  const floor=f('시설에서 해당 바닥에 이 공의 충격 허용');
  await floor.selectOption('no');await review();
  await expect(page.getByText(/수행 불가 · 시설에서/).first()).toBeVisible();
  await page.getByRole('button',{name:/바닥 내리치기 수행 조건 수정/}).click();
  await expect(floor).toBeFocused();await floor.selectOption('yes');
  await slam.getByLabel('강도·척도',{exact:true}).fill('노력 0~10 중 3');
  await expect(floor).toHaveValue('unknown');await confirmConditions(slam);
  await page.setViewportSize({width,height:1080});
  await slam.locator('.allocation-fields').evaluate(el=>el.scrollIntoView({block:'start'}));
  await slam.locator('.allocation-fields').screenshot({path:info.outputPath('slam.png')});
  await page.setViewportSize({width,height:940});
  const jump=await exercise('jump-stick','추가 중량 없이 실시');
  await impactDose(jump,'jump');await confirmConditions(jump);
  await expect(jump.getByText(/맨몸 0개/)).toHaveCount(0);
  const pause=f('착지 후 멈춤 (초)');
  await pause.fill('0');await review();
  await page.getByRole('button',{name:/점프 후 멈추기 세트·반복·착지 후 멈춤 수정/}).click();
  await expect(pause).toBeFocused();await pause.fill('3');await confirmConditions(jump);
  await noOverflow(page);await jump.locator('.side-dose').evaluate(el=>el.scrollIntoView({block:'start'}));
  await jump.locator('.side-dose').screenshot({path:info.outputPath('jump.png')});
  await finish(['무반발 슬램볼','개당 2.5 kg','회수 후 준비 3초','착지 후 멈춤 3초','지도자 입회 필수','3분 54초'],info.outputPath('impact.pdf'));
});

for(const width of [390,768,1440]) test(width+'px 서스펜션 · 고정점과 기울기 수정 후 양손 로우와 프레스를 재검토한다',async({page},info)=>{
  const {f,add,start,exercise,review,finish}=await beginToolPlan(page,width);
  await add('서스펜션 트레이너');await f('서스펜션 제품 모델').fill('합성 S1');
  for(const site of ['1번','2번']){
    await add('서스펜션 전용 고정점');
    await f('시설 내 고정점 위치·번호').fill(site);
    await f('전용 고정점 연결 방식').selectOption({index:1});
    await f('시설 점검 근거 (내부 기록)').fill('비공개 점검표 '+site);
  }
  await start('서서 당기기와 밀기');
  const row=await exercise('suspension-row','줄과 발 위치를 유지');
  const support='함께 필요한 지지물 · 서스펜션 전용 고정점';
  await suspensionDose(row);await review();
  await page.getByRole('button',{name:/양손 로우 서스펜션 전용 고정점 수정/}).click();
  const point=row.getByLabel(support,{exact:true});
  await expect(point).toBeFocused();await point.selectOption({index:1});await confirmConditions(row);
  const guard=row.getByLabel('매번 현장 지도자가 동작을 직접 관찰');
  await point.selectOption({index:2});await expect(guard).toHaveValue('unknown');await confirmConditions(row);
  const angle=f('직립 기준 기울기 (°)');
  await angle.fill('90');await expect(guard).toHaveValue('unknown');await review();
  await page.getByRole('button',{name:/양손 로우 직립 기준 기울기 .* 수정/}).click();
  await expect(angle).toBeFocused();await angle.fill('22.5');await confirmConditions(row);
  const setup=row.locator('.suspension-setup');
  await setup.evaluate(el=>el.scrollIntoView({block:'center'}));await setup.screenshot({path:info.outputPath('angle.png')});
  const press=await exercise('suspension-press','확인한 시작 자세 유지');
  await suspensionDose(press,true);await press.getByLabel(support,{exact:true}).selectOption({index:2});
  await confirmConditions(press);
  const intact=press.getByLabel(/연결부에 마모나 손상/);
  await intact.selectOption('no');await review();
  await expect(page.getByText(/수행 불가 · 줄·손잡이/).first()).toBeVisible();
  await page.getByRole('button',{name:/체스트 프레스 수행 조건 수정/}).click();
  await expect(intact).toBeFocused();await intact.selectOption('yes');await noOverflow(page);
  if(width===1440){await storageAction(page,'작업 저장');await page.reload();await storageAction(page,'저장한 운동계획');}
  await finish(['합성 S1','2번','직립에서 22.5°','앞으로 가볍게 기울임','A선, 골반 너비','B선, 골반 너비','50초','고정·줄 점검'],info.outputPath('trainer.pdf'));
  await expect(page.locator('.member-output')).not.toContainText('비공개');
});

for (const width of [390,768,1440]) test(width+'px 반구 균형 · 돔과 지지 확인 후 자세를 변경하고 재검토한다',async({page},info)=>{
  const {f,add,start,review,finish,exercise}=await beginToolPlan(page,width);
  await add('난간');await add('반구형 균형기구');
  await f('균형기구 모델').selectOption({index:1});await f('위로 향한 면').selectOption('돔이 위');
  await start('지도자와 균형 연습');
  const root=await exercise('dome-stand','난간 지지와 발 간격 유지');
  await inputMovement(root,'together','양발 서기','돔 위 두 발 간격','골반 너비',8);
  await confirmConditions(root);
  await f('돔 위 두 발 간격').fill('발 사이 12 cm');
  const guard=f('매회 지도자가 곁에서 직접 보조');
  await expect(guard).toHaveValue('unknown');await confirmConditions(root);await guard.selectOption('no');await review();
  await page.getByRole('button',{name:/돔 양발 서기 수행 조건 수정/}).click();
  await expect(guard).toBeFocused();await confirmConditions(root);
  await finish(['균형 돔 양발 서기','BOSU Pro Balance Trainer','돔이 위','고정 난간','발 사이 12 cm','39초','매회 8초 유지'],info.outputPath('dome.pdf'));
});

for (const width of [390,768,1440]) test(width+'px 수중 구간 · 개인 허용 범위를 벗어난 풀을 다시 선택한다',async({page},info)=>{
  const {f,add,start,review,finish,exercise}=await beginToolPlan(page,width);
  for(const depth of ['125','100']){
    await add('난간 수중 보행 구간');await f('풀 구간 이름').fill('연습 풀 '+depth);await f('구간 수심 (cm)').fill(depth);
  }
  await start('난간 구간 걷기');const root=await exercise('pool-walk','지정 구간 사용');await poolDose(root);
  const lane=f('장소별 장비 선택');await lane.selectOption({index:1});await confirmConditions(root);await review();
  await expect(page.getByText(/125 cm가 개인 허용 범위 밖/).first()).toBeVisible();
  await page.getByRole('button',{name:/수중 난간 잡고 앞으로 걷기 장소별 장비 선택 수정/}).click();
  await expect(lane).toBeFocused();await lane.selectOption({index:2});await expect(f('시설의 구조 인력과 비상 대응 절차 확인')).toHaveValue('unknown');
  await confirmConditions(root);
  await finish(['수심 100 cm','90~110 cm','편도 6 m','경사로 이용','2분 54초'],info.outputPath('pool.pdf'));
});

for (const width of [390,768,1440]) test(width+'px 그룹 순환 · 동시 점유를 고치고 저장한 운영표로 재검토한다',async({page},info)=>{
  const {f,start,click,review,finish,exercise}=await beginToolPlan(page,width);
  await page.locator('.inventory-row button').filter({hasText:'의자'}).first().click();await f('보유 수량 (개)').fill('3');
  await start('앉았다 일어나기 연습');const root=await exercise('chair-squat','의자 사용');
  await root.getByLabel('사용 수량 (개)',{exact:true}).fill('1');
  await click('그룹 순환표 추가');const area=page.locator('.circuit-editor');
  await f('구역 이름').fill('내부 A구역');await f('구역 정원 (명)').fill('3');
  await f('최소 이동 시간 (초)').fill('0');await f('동시 관찰 가능 구역 수').fill('1');
  await click('참여 조 추가');
  for(const team of await area.locator('fieldset').all()){
    await team.getByLabel('조 인원 (명)').fill('3');await team.getByLabel('사용 구역').selectOption('0');
    await team.getByLabel('시작 (초)').fill('0');
  }
  await f('현장 관찰').selectOption('yes');await expect(area).toContainText('의자 6개가 동시에 필요');
  await review();await page.getByRole('button',{name:'그룹 순환표 수정'}).click();await expect(area).toBeFocused();
  await area.getByLabel('시작 (초)').last().fill('120');
  await expect(f('현장 관찰')).toHaveValue('unknown');
  await f('현장 관찰').selectOption('yes');await expect(area.locator('.circuit-errors')).toHaveCount(0);
  await expect(area).toContainText('2개 조 · 6명');await noOverflow(page);
  const summary=area.locator('.circuit-summary');await summary.evaluate(el=>el.scrollIntoView({block:'center'}));
  await summary.screenshot({path:info.outputPath('circuit.png')});
  if(width===1440){await storageAction(page,'작업 저장');await page.reload();await storageAction(page,'저장한 운동계획');
    await expect(f('현장 관찰')).toHaveValue('yes');}
  await finish(['의자 앉았다 일어나기'],info.outputPath('circuit.pdf'));
  await expect(page.locator('.member-output')).not.toContainText('내부 A구역');
});

for (const width of [390,768,1440]) test(width+'px 지팡이 동반 · 맞춤 기구와 보행 방법의 손을 대조하고 재확인한다',async({page},info)=>{
  const {f,add,start,review,finish,exercise}=await beginToolPlan(page,width);
  await add('개인용 한점 지팡이');await f('개인용 지팡이 표식').fill('파란 띠');
  await f('손잡이 높이 (cm)').fill('84.5');await f('지팡이 잡는 손').selectOption('왼손');
  await start('실내 직선 연습');const root=await exercise('cane-walk','개인 맞춤 설정 유지');await caneDose(root);
  const method=f('전문가가 확인한 지지·부하와 보행 방법');
  await method.fill('오른손으로 지지');await confirmConditions(root);await review();
  await expect(page.getByText(/사용할 손이 개인용 지팡이 설정/).first()).toBeVisible();
  await page.getByRole('button',{name:/동반 직선 보행 전문가가 확인한 지지/}).click();await expect(method).toBeFocused();
  await method.fill('왼손 지지, 확인한 보폭 유지');await expect(f('전문가가 개인에게 맞춘 지팡이와 높이·사용 측 확인')).toHaveValue('unknown');
  await method.fill('왼손 지팡이, 부축 필수');
  const helper=f('동반자 역할과 이동 지원');
  await helper.fill('곁에서 관찰만 가능');await confirmConditions(root);await review();
  await expect(page.getByText(/관찰만 가능한 동반자로 진행할 수 없습니다/).first()).toBeVisible();
  await page.getByRole('button',{name:/동반 직선 보행 동반자 역할/}).click();await expect(helper).toBeFocused();
  await method.fill('왼손 지지, 확인한 보폭 유지');await helper.fill('곁에서 정지와 이동 보조');
  await confirmConditions(root);await finish(['파란 띠','왼손','84.5 cm','편도 5 m','이동 보조','55초'],info.outputPath('cane.pdf'));
});

for (const width of [390,768,1440]) test(width+'px TUG · 별도 실측을 정정하고 저장 복구 후 회원용 계획에서 제외한다',async({page},info)=>{
  const {f,click,start,finish,exercise}=await beginToolPlan(page,width);
  await page.getByText(/보행 검사 TUG · 선택/).first().click();await click('TUG 검사 기록 추가');
  const panel=page.locator('.tug-editor:visible').first();
  const submit=page.getByRole('button',{name:'검사 기록 확정',exact:true});
  await f('TUG 검사일').fill('2026-12-11');await f('TUG 검사 상태').selectOption('측정 완료');
  await f('표시선까지 거리').selectOption('3 m');await f('검사에 사용한 보조기').selectOption('지팡이');
  const time=f('TUG 실측 시간 (초)');await time.fill('12,50');await expect(submit).toBeDisabled();
  await expect(panel.getByText(/실제 수행이 일치할 때만/)).toBeVisible();
  await panel.getByText(/다시 확인할 구간과 관찰 기록/).click();
  await expect(panel.getByText('발을 끎')).toHaveCount(0);
  await panel.getByLabel('이동 중',{exact:true}).check();
  await panel.getByText(/다시 확인할 구간과 관찰 기록/).click();
  await time.fill('12.50');
  for(const c of await panel.locator('.tug-form .tug-check:visible input').all())await c.check();
  await submit.click();await expect(panel).toContainText('측정 완료 · 12.50초');
  await click('기록 1 정정');await expect(submit).toBeDisabled();await time.fill('12.45');
  await page.getByLabel(/관찰자로서 검사일과/).check();await submit.click();
  await expect(panel).toContainText('정정 전');await expect(panel).toContainText('12.45초');
  await panel.locator('.tug-record').first().locator('summary').click();
  await expect(panel.locator('.tug-record').first()).toContainText('재확인 구간과 관찰 기록 · 이동 중');
  await panel.locator('.tug-record').first().evaluate(el=>el.scrollIntoView({block:'center'}));
  await panel.locator('.tug-record').first().screenshot({path:info.outputPath('tug.png')});
  await start('합성 반복 연습');await exercise('squat','맨몸만 사용');
  if(width===1440){
    await storageAction(page,'작업 저장');await page.reload();await storageAction(page,'저장한 운동계획');
    await page.getByText('회원 정보 확인·수정',{exact:true}).click();
    await panel.locator('summary').first().click();await expect(panel.locator('.tug-record')).toHaveCount(2);
    await expect(panel).toContainText('정정 전');
  }
  await finish(['맨몸 스쿼트'],info.outputPath('tug.pdf'));
  await expect(page.locator('.member-output')).not.toContainText('12.45');
});

for (const width of [390,768,1440]) test(width+'px 확인 목록 · 확인 전 보류 후 초안과 대안·재검토·저장 복구',async({page},info)=>{
  await page.setViewportSize({width,height:900});page.setDefaultTimeout(6000);
  await member(page,'new');
  const click=(name:string)=>page.getByRole('button',{name,exact:true}).click();
  const f=(name:string)=>page.getByLabel(name,{exact:true});
  const compact=await page.getByRole('navigation',{name:'정보 입력 이동'}).isVisible();
  if(compact) await panel(page,'setup','회원 정보');
  await page.getByText('확인한 동작과 시작 분량 (선택)',{exact:true}).click();
  for(const name of ['확인한 저항운동만 사용','맨몸 스쿼트','의자 앉았다 일어나기','덤벨 로우'])
    await page.getByRole('checkbox',{name,exact:true}).check();
  if(compact) await panel(page,'setup','계획 준비');
  await click('운동계획 초안 만들기');await expect(page.getByRole('alert')).toContainText('기본 정보·환경');
  if(compact) await panel(page,'setup','회원 정보');
  await f('확인 상태 · 기본 정보·환경').selectOption('confirmed');
  if(compact) await panel(page,'setup','계획 준비');
  await click('운동계획 초안 만들기');await noOverflow(page);
  const basis=page.getByRole('region',{name:'저항운동 선택 기준'});
  await expect(basis).toContainText('덤벨 로우 (덤벨)');
  await expect(page.locator('.exercise-card')).toHaveCount(4);
  await basis.evaluate(el=>el.scrollIntoView({block:'center'}));
  await basis.screenshot({path:info.outputPath('selection.png')});
  const squat=page.locator('.exercise-card').filter({hasText:'맨몸 스쿼트'});
  await squat.locator('summary').click();await squat.getByRole('button',{name:'운동 대안 비교'}).click();
  await f('바꾸려는 이유').fill('의자 사용');await click('대안 찾기');
  await expect(page.locator('.alternative-card')).toHaveCount(1);
  await expect(page.locator('.alternative-card')).toContainText('수행 확인 목록');
  await click('적용하고 상담 계속');
  if(compact) await panel(page,'work','검토·확정');
  await page.getByRole('button',{name:/의자 앉았다 일어나기 세트 수정$/}).click();
  await enterReplacementDose(page.locator('.exercise-card').filter({hasText:'의자 앉았다 일어나기'}),'2','5','90');
  if(compact) await panel(page,'work','검토·확정');
  await click('전체 계획 검토');
  await f('계획 확인자').fill('합성 검토자');await page.getByRole('checkbox',{name:/실행량·제한·부하/}).check();
  await click('회원용 계획 확정');
  await expect(page.locator('.member-output')).toContainText('의자 앉았다 일어나기');
  await expect(page.locator('.member-output')).not.toContainText('덤벨 로우');
  await storageAction(page,'이 브라우저에 저장');await page.reload();await storageAction(page,'저장한 운동계획');
  if(compact) await panel(page,'work','계획·대안');
  await expect(basis).toContainText('확인한 저항운동만 사용');
  await noOverflow(page);
});

for (const width of [390,768,1440]) test(width+'px 원문 수치 · 금지 시간과 휴식은 운동 시간으로 제시하지 않는다',async({page},info)=>{
  await page.setViewportSize({width,height:900});page.setDefaultTimeout(5000);
  await member(page,'import');
  const field=(name:string)=>page.getByLabel(name,{exact:true});
  await field('기존 계획 원문').fill('2026-12-30\n걷기; 휴식: 3분; 주 3회; 주의: 10분 이상 금지');
  await page.getByRole('button',{name:'원문 읽고 확인하기',exact:true}).click();
  await expect(field('운동 시간 (분)')).toHaveValue('');
  await expect(field('세트 사이 휴식 (초)')).toHaveValue('180');
  await field('운동 시간 (분)').evaluate(e=>e.scrollIntoView({block:'center'}));
  await page.screenshot({path:info.outputPath('import.png')});
  await field('운동 시간 (분)').fill('8');
  for (const label of ['운동 목적','강도·척도','부하 또는 현장 부하 결정 방법','수행 설명','조절·중단·재확인 조건']) await field(label).fill('합성 직접 확인');
  await page.getByRole('checkbox',{name:/원문과 일정/}).check();
  await noOverflow(page);
});

for (const width of [390,768,1440]) test(width+'px 개인화 초안 · 가능 상한과 다른 희망 분량을 확인·저장하고 대안 적용 뒤 다시 대조한다',async({page},info)=>{
  await page.setViewportSize({width,height:900});page.setDefaultTimeout(6000);
  await member(page,'new');
  const click=(name:string)=>page.getByRole('button',{name,exact:true}).click();
  const f=(name:string)=>page.getByLabel(name,{exact:true});
  const compact=await page.getByRole('navigation',{name:'정보 입력 이동'}).isVisible();
  if(compact)await panel(page,'setup','회원 정보');
  await f('우선 목표 / 케이스').selectOption('strength');
  await f('주당 가능 횟수').fill('4');await f('회당 가능 시간 (분)').fill('45');
  await page.getByText('최근 7일 운동·희망 일정 (선택)',{exact:true}).click();
  await f('희망 횟수 (주당)').fill('2');await f('희망 시간 이내 (회당 분)').fill('30');
  await page.getByText('확인한 동작과 시작 분량 (선택)',{exact:true}).click();
  await f('현재 수행을 확인한 유산소 운동 (선택)').selectOption('walk');
  await f('확인한 회당 유산소 시간 상한 (분, 선택)').fill('15');
  await f('합의한 회당 유산소 시작 시간 (분)').fill('10');
  if(compact)await panel(page,'setup','계획 준비');
  await click('운동계획 초안 만들기');await expect(page.getByRole('alert')).toContainText('확인');
  if(compact)await panel(page,'setup','회원 정보');
  await f('확인 상태 · 기본 정보·환경').selectOption('confirmed');
  await f('희망 시간 이내 (회당 분)').fill('31');await f('희망 횟수 (주당)').fill('1');
  await expect(f('확인 상태 · 기본 정보·환경')).toHaveValue('confirmed');
  await f('희망 시간 이내 (회당 분)').fill('30');await f('희망 횟수 (주당)').fill('2');
  if(compact)await panel(page,'setup','계획 준비');
  await click('운동계획 초안 만들기');
  await openSchedule(page);
  await click('기간');
  await expect(page.locator('.schedule-list li button')).toHaveCount(4);
  const basis=page.locator('details[aria-label="회차 구성과 입력 대조"]');
  await basis.locator('summary').click();await expect(basis).toContainText('희망 주 2회');
  await expect(basis).toContainText('새 초안 기준 · 같은 목적에서 확인한 기준 동작이 있으면 우선 반복합니다.');
  await expect(basis).toContainText('이 회차에 수행 확인 목록과 일치하는 저항운동이 없습니다.');
  await expect(basis).toContainText('가능 주 4회');await expect(basis).toContainText('현재 유산소 · 걷기 10분');
  await basis.evaluate(e=>e.scrollIntoView({block:'center'}));await basis.screenshot({path:info.outputPath('basis.png')});
  await noOverflow(page);await storageAction(page,'작업 저장');await page.reload();await storageAction(page,'저장한 운동계획');
  if(compact)await panel(page,'work','계획·대안');
  await basis.locator('summary').click();await expect(basis).toContainText('유산소 시작 합의 · 걷기 10분');
  await openAlternatives(page);
  await click('세션 대안');await f('바꾸려는 이유').fill('단축 비교');
  await f('단축 후 목표 시간 (분 이하)').fill('10');await f('유지할 유산소 시간 (분 이상, 선택)').fill('10');
  await click('대안 찾기');
  await expect(page.locator('.alternative-results')).toContainText('유산소만 10분을 유지하면 목표 상한 10분');
  await noOverflow(page);await expect(page.locator('.alternative-results')).toBeFocused();
  await f('유지할 유산소 시간 (분 이상, 선택)').fill('');
  await expect(f('유지할 유산소 시간 (분 이상, 선택)')).toHaveValue('');
  await f('단축 후 목표 시간 (분 이하)').fill('20');await f('단축할 때 유지할 분량').selectOption('sets');
  await click('대안 찾기');await click('적용하고 상담 계속');
  await expect(basis).not.toContainText('현재 유산소 · 걷기 10분');
  await click('대안 적용 전으로 되돌리고 재검토');
  if(compact)await panel(page,'work','검토·확정');
  await f('계획 확인자').fill('합성 검토자');await page.getByRole('checkbox',{name:/실행량·제한·부하/}).check();
  await click('회원용 계획 확정');await expect(page.locator('.member-output')).toContainText('걷기');
  await noOverflow(page);
  await click('계획 상담으로 돌아가기');
  if(compact)await panel(page,'work','회원 정보');
  else await page.getByText('회원 정보 확인·수정',{exact:true}).click();
  await f('회당 가능 시간 (분)').fill('20');
  if(compact)await panel(page,'work','계획·대안');
  await expect(basis).toContainText('초과 약 2.3분');
  await expect(basis).toContainText('가능 시간 기준');
});

for(const width of [390,768,1440])test(width+'px 가능 요일 · 연말 일정 이동과 주차 대조에서 날짜 오류를 바로 수정한다',async({page},info)=>{
  await page.setViewportSize({width,height:900});page.setDefaultTimeout(5000);
  const click=(name:string)=>page.getByRole('button',{name,exact:true}).click();
  const field=(name:string)=>page.getByLabel(name,{exact:true});
  await member(page,'new');
  const compact=await page.getByRole('navigation',{name:'정보 입력 이동'}).isVisible();
  if(compact)await panel(page,'setup','회원 정보');
  await page.getByText('운동 가능 요일 · 미지정',{exact:true}).click();
  for(const day of ['월','화','목','금'])await click(day+'요일 가능');
  await noOverflow(page);
  if(compact)await panel(page,'setup','계획 준비');
  await click('운동계획 초안 만들기');
  await openSchedule(page);
  await click('기간');
  const list=page.locator('.schedule-list li button');
  await expect(list.first()).toContainText('2026-12-31 (목)');await expect(list.nth(1)).toContainText('2027-01-04 (월)');
  await openAlternatives(page);
  await click('주간 대안');await field('바꾸려는 이유').fill('새해 일정');
  await field('옮길 첫 운동일').fill('2027-01-04');await click('대안 찾기');
  await expect(page.locator('.alternative-results')).toContainText('첫 운동일 후보는 2027‑01‑01');
  await page.locator('.alternative-results').screenshot({path:info.outputPath('blocked.png')});
  await noOverflow(page);await field('옮길 첫 운동일').fill('');await click('대안 찾기');
  await expect(page.locator('.alternative-card')).toHaveCount(1);
  await click('적용하고 상담 계속');
  await expect(list.first()).toContainText('2027-01-01 (금)');
  const period=page.locator('.period-comparison');
  await period.locator('summary').click();await expect(period.locator('.period-week')).toHaveCount(2);
  await expect(period.locator('.period-week').last()).toContainText('날짜 간격 2일');
  await period.evaluate(e=>e.scrollIntoView({block:'center'}));
  await period.screenshot({path:info.outputPath('period.png')});await noOverflow(page);
  await period.locator('.period-week').last().getByRole('button').first().click();
  await expect(field('세션 날짜')).toHaveValue('2027-01-07');
  await openSessionInfo(page);
  await field('세션 날짜').fill('');
  await openAlternatives(page);
  await click('주간 대안');await field('바꾸려는 이유').fill('날짜 확인');await click('대안 찾기');
  await expect(page.locator('.alternative-results')).toContainText('세션 날짜를 계획 기간 안으로');
  await openSessionInfo(page);
  await field('세션 날짜').fill('2027-01-06');
  if(compact)await panel(page,'work','검토·확정');
  await click('전체 계획 검토');
  await click('2027-01-06 날짜 수정');await expect(field('세션 날짜')).toBeFocused();
  await openSessionInfo(page);
  await field('세션 날짜').fill('2027-01-07');
  await storageAction(page,'작업 저장');await page.reload();await storageAction(page,'저장한 운동계획');
  if(compact)await panel(page,'work','검토·확정');
  await click('전체 계획 검토');await expect(page.getByText('운동 가능 요일 밖',{exact:true})).toHaveCount(0);
  await field('계획 확인자').fill('합성 검토자');await page.getByRole('checkbox',{name:/실행량·제한·부하/}).check();
  await click('회원용 계획 확정');await expect(page.locator('.member-output')).toContainText('2027-01-07');
});

test('가능 요일 · 가져온 날짜는 보존하고 검토에서 날짜 필드로 이동한다',async({page})=>{
  await page.setViewportSize({width:1440,height:900});page.setDefaultTimeout(5000);
  await member(page,'import');
  const click=(name:string)=>page.getByRole('button',{name,exact:true}).click();
  await page.getByText('운동 가능 요일 · 미지정',{exact:true}).click();await click('목요일 가능');
  await page.getByLabel('기존 계획 원문',{exact:true}).fill('2026-12-30\n걷기 10분; 휴식 0초');
  await click('원문 읽고 확인하기');await click('전체 계획 검토');
  await click('2026-12-30 날짜 수정');
  const date=page.getByLabel('세션 날짜',{exact:true});
  await expect(date).toBeFocused();await expect(date).toHaveValue('2026-12-30');
  const confirmed=page.getByRole('checkbox',{name:/원문과 일정/});await confirmed.check();
  await date.fill('2026-12-31');await expect(confirmed).not.toBeChecked();await click('전체 계획 검토');
  await expect(page.getByText('운동 가능 요일 밖',{exact:true})).toHaveCount(0);
});

async function walkingOrder(page:Page, minutes:string) {
  const f=(name:string)=>page.getByLabel(name,{exact:true});
  const click=(name:string)=>page.getByRole('button',{name,exact:true}).click();
  await click('재활 허용 범위 입력');
  for(const [k,v] of Object.entries({'프로토콜·수술/상태':'합성 허용표','프로토콜 버전':'1','담당자 지시 출처':'합성 기록 하나','확인한 현재 단계':'합성 구간 가',
    '확인한 기능·동반 처치':'기능 확인 기록','금지·허용 범위와 중단 조건':'범위 밖 중단','다음 검토·진행 조건':'담당자 재확인 전 유지','허용 범위 확인자':'합성 담당자',
    '허용 범위 확인일':'2026-12-12','담당자가 허용한 주당 세션 상한':'2','지시한 주당 구성 횟수':'1'})) await f(k).fill(v);
  await click('허용 운동 추가');await f('운동 1').selectOption('walk');
  await f('지시 구분 1').selectOption('required');
  for(const [k,v] of Object.entries({'확인 시간 (분)':minutes,'확인 휴식 (초)':'0','허용 강도·척도':'대화 가능한 속도',
    '허용 범위·수행 지시':'확인한 복도만','확인 부하·결정 방법':'추가 부하 없음','확인 조절·중단 조건':'불편하면 중단하고 다시 확인'}))await f(k+' 1').fill(v);
  await f('프로토콜 확인 상태').selectOption('confirmed');
}

for(const width of [390,768,1440])test(width+'px 재활 상한 · 일반 목표와 지시를 함께 대조하고 상충 시 임의로 줄이지 않는다',async({page},info)=>{
  await page.setViewportSize({width,height:900});page.setDefaultTimeout(5000);await member(page,'new');
  const click=(name:string)=>page.getByRole('button',{name,exact:true}).click();
  const f=(name:string)=>page.getByLabel(name,{exact:true});
  const compact=await page.getByRole('navigation',{name:'정보 입력 이동'}).isVisible();
  if(compact)await panel(page,'setup','회원 정보');
  await f('우선 목표 / 케이스').selectOption('body_composition');
  await page.getByText('확인한 동작과 시작 분량 (선택)',{exact:true}).click();
  const ceiling=f('확인한 회당 유산소 시간 상한 (분, 선택)');
  await ceiling.fill('5');await f('확인 상태 · 기본 정보·환경').selectOption('confirmed');
  await walkingOrder(page,'8');await expect(ceiling).toHaveValue('5');
  if(compact)await panel(page,'setup','계획 준비');
  await click('운동계획 초안 만들기');
  const error=page.getByRole('alert');await expect(error).toContainText('상한');
  await expect(error).toContainText('걷기 8분');await expect(error).toContainText('유산소 합계 5분');
  await error.evaluate(e=>e.scrollIntoView({block:'center'}));await error.screenshot({path:info.outputPath('hold.png')});
  if(compact)await panel(page,'setup','회원 정보');
  await expect(f('확인 시간 (분) 1')).toHaveValue('8');
  await f('확인 시간 (분) 1').fill('5');
  await f('다음 검토·진행 조건').fill('걷기 최대 4분');
  await f('프로토콜 확인 상태').selectOption('confirmed');
  if(compact)await panel(page,'setup','계획 준비');await click('운동계획 초안 만들기');
  await expect(error).toContainText('재활 진행 조건');
  await expect(error).toContainText('걷기 최대 4분');
  if(compact)await panel(page,'setup','회원 정보');
  await expect(f('확인 시간 (분) 1')).toHaveValue('5');
  await f('다음 검토·진행 조건').fill('의사 승인 후 걷기 5분 가능');
  await f('프로토콜 확인 상태').selectOption('confirmed');
  if(compact)await panel(page,'setup','계획 준비');await click('운동계획 초안 만들기');
  await expect(error).toContainText('의사 승인 후 걷기 5분 가능');
  await error.screenshot({path:info.outputPath('permission.png')});
  if(compact)await panel(page,'setup','회원 정보');
  await f('확인한 기능·동반 처치').fill('보행 10분 이상 가능');
  await f('다음 검토·진행 조건').fill('담당자 재확인 전 유지');
  await f('프로토콜 버전').fill('2');await f('프로토콜 확인 상태').selectOption('confirmed');
  if(compact)await panel(page,'setup','계획 준비');await click('운동계획 초안 만들기');
  if(compact)await panel(page,'work','검토·확정');
  await click('전체 계획 검토');await f('계획 확인자').fill('합성 확인자');
  const context=page.getByRole('region',{name:'확정 전 회원 기록 대조'});
  await expect(context).toContainText('합성 허용표 · 2 · 합성 구간 가');
  await expect(context).toContainText('보행 10분 이상 가능');
  await expect(context).toContainText('담당자 재확인 전 유지');
  await click('허용표 대조');
  await expect(page.locator('#work-member .rehab-editor')).toBeFocused();
  if(compact)await panel(page,'work','검토·확정');
  await page.getByRole('checkbox',{name:/실행량·제한·부하/}).check();await click('회원용 계획 확정');
  await expect(page.locator('.member-output')).toContainText('5분');await noOverflow(page);
});

for(const width of [390,768,1440]) test(width+'px 제한 확인 · 내용 보존과 직접 정정 후 재검토 및 최근 활동 위치',async({page},info)=>{
  await page.setViewportSize({width,height:900});page.setDefaultTimeout(5000);await member(page,'new');
  const f=(name:string)=>page.getByLabel(name,{exact:true});
  const click=(name:string)=>page.getByRole('button',{name,exact:true}).click();
  const compact=await page.getByRole('navigation',{name:'정보 입력 이동'}).isVisible();
  const review=async()=>{if(compact)await panel(page,'work','검토·확정');await click('전체 계획 검토');};
  if(compact)await panel(page,'setup','회원 정보');
  const status=f('확인 상태 · 운동 제한');
  await status.selectOption('confirmed');await f('내용 · 운동 제한').fill('담당자 제한 기록');
  await f('현재 활동·확인한 기능').fill('미확인');
  if(compact)await panel(page,'setup','계획 준비');await click('운동계획 초안 만들기');
  await review();await click('최근 활동 확인하기');await expect(f('현재 활동·확인한 기능')).toBeFocused();
  await f('현재 활동·확인한 기능').fill('합성 문진으로 최근 운동하지 않았음을 확인');
  await f('확인 상태 · 기본 정보·환경').selectOption('confirmed');
  await review();await click('운동 제한 확인하기');await expect(status).toBeFocused();
  page.once('dialog',d=>d.dismiss());await status.selectOption('not_applicable');
  await expect(status).toHaveValue('confirmed');
  page.once('dialog',d=>d.accept());await status.selectOption('not_applicable');
  await expect(f('내용 · 운동 제한')).toHaveValue('담당자 제한 기록');
  await expect(f('출처 · 운동 제한')).toHaveValue('');
  await f('출처 · 운동 제한').fill('합성 정정 기록');await f('확인일 · 운동 제한').fill('2026-12-12');
  await review();await expect(page.locator('.review-findings')).toContainText('제한 없음과 기록된 내용');
  await click('운동 제한 확인하기');await status.evaluate(e=>e.scrollIntoView({block:'center'}));
  await page.screenshot({path:info.outputPath('clarify.png')});
  await f('내용 · 운동 제한').fill('');
  await status.selectOption('unknown');
  page.once('dialog',d=>d.accept());await status.selectOption('not_applicable');
  await expect(f('확인일 · 운동 제한')).toHaveValue('');await expect(f('출처 · 운동 제한')).toHaveValue('');
  await f('출처 · 운동 제한').fill('합성 정정 확인');await f('확인일 · 운동 제한').fill('2026-12-12');await review();
  await f('계획 확인자').fill('합성 검토자');await page.getByRole('checkbox',{name:/실행량·제한·부하/}).check();
  await click('회원용 계획 확정');await expect(page.locator('.member-output')).toContainText('걷기');
});

for(const width of [390,768,1440])test(width+'px 구성 대조 · 체성분 초안의 실제 순서와 분량을 대안 적용 후 다시 계산',async({page},info)=>{
  await page.setViewportSize({width,height:900});page.setDefaultTimeout(6000);
  await member(page,'new');
  const click=(name:string)=>page.getByRole('button',{name,exact:true}).click();
  const f=(name:string)=>page.getByLabel(name,{exact:true});
  const compact=await page.getByRole('navigation',{name:'정보 입력 이동'}).isVisible();
  if(compact)await panel(page,'setup','회원 정보');
  await f('우선 목표 / 케이스').selectOption('body_composition');
  await page.getByText('확인한 동작과 시작 분량 (선택)',{exact:true}).click();
  await f('현재 수행을 확인한 유산소 운동 (선택)').selectOption('walk');
  await f('확인 상태 · 기본 정보·환경').selectOption('confirmed');
  if(compact)await panel(page,'setup','계획 준비');
  await click('운동계획 초안 만들기');
  const basis=page.locator('.plan-basis');
  await basis.locator('summary').click();await expect(basis).toContainText('유산소 → 저항');
  await expect(basis).toContainText('저항 6세트');await expect(basis).toContainText('현재 유산소 · 걷기 20분');
  await noOverflow(page);await basis.screenshot({path:info.outputPath('priority.png')});
  await openAlternatives(page);
  await click('세션 대안');await f('바꾸려는 이유').fill('시간 단축');
  await f('단축 후 목표 시간 (분 이하)').fill('30');await f('단축할 때 유지할 분량').selectOption('aerobic');
  await click('대안 찾기');await click('적용하고 상담 계속');
  if(compact)await panel(page,'work','계획·대안');
  await expect(basis).toContainText('저항 3세트');await expect(basis).toContainText('현재 유산소 · 걷기 20분');
  await click('대안 적용 전으로 되돌리고 재검토');
  await expect(basis).toContainText('저항 6세트');await noOverflow(page);
});

for(const width of [390,768,1440])test(width+'px 재활 지시 변경 · 이전 승인과 대안 복원을 분리하고 원문 재대조 후 두 판을 보존',async({page},info)=>{
  await page.setViewportSize({width,height:900});page.setDefaultTimeout(5000);
  await member(page,'import');
  const click=(name:string)=>page.getByRole('button',{name,exact:true}).click();
  const f=(name:string)=>page.getByLabel(name,{exact:true});
  const compact=await page.getByRole('navigation',{name:'정보 입력 이동'}).isVisible();
  const move=async(name:string)=>{if(compact)await panel(page,'work',name);};
  const source=page.getByRole('checkbox',{name:/원문과 일정/});
  const approve=async()=>{
    await move('검토·확정');await click('전체 계획 검토');
    await f('계획 확인자').fill('합성 확인자');
    await page.getByRole('checkbox',{name:/실행량·제한·부하/}).check();
    await click('회원용 계획 확정');
  };
  const apply=async()=>{
    page.once('dialog',dialog=>dialog.accept());
    await click('이 지시대로 운동·실행량 수정');
    await expect(source).not.toBeChecked();
  };
  await f('계획 기간 (주)').fill('1');
  if(compact)await panel(page,'setup','회원 정보');
  await walkingOrder(page,'5');
  if(compact)await panel(page,'setup','계획 준비');
  await f('기존 계획 원문').fill('2026-12-30\n걷기 5분; 휴식 0초');
  await click('원문 읽고 확인하기');
  if(await f('대조할 허용 지시').isVisible())await f('대조할 허용 지시').selectOption({index:1});
  await apply();await source.check();await approve();
  const output=page.locator('.member-output');
  await expect(output).toContainText('합성 구간 가');
  const original=await output.innerText();
  await click('계획 상담으로 돌아가기');
  await openAlternatives(page);
  await click('주간 대안');
  await f('바꾸려는 이유').fill('방문일 변경');await f('옮길 첫 운동일').fill('2026-12-31');
  await click('대안 찾기');await click('적용하고 상담 계속');
  await move('계획·대안');await expect(source).not.toBeChecked();
  const undo=page.getByRole('button',{name:'대안 적용 전으로 되돌리고 재검토'});
  await expect(undo).toBeVisible();
  await move('회원 정보');
  if(!compact)await page.getByText('회원 정보 확인·수정',{exact:true}).click();
  await f('프로토콜 버전').fill('2');
  await f('프로토콜 확인 상태').selectOption('confirmed');
  await move('계획·대안');await expect(undo).toHaveCount(0);await source.check();
  await move('회원 정보');await f('확인한 현재 단계').fill('합성 구간 나');
  await f('프로토콜 확인 상태').selectOption('confirmed');
  await move('계획·대안');await expect(source).not.toBeChecked();
  await storageAction(page,'작업 저장');await page.reload();await storageAction(page,'저장한 운동계획');
  await expect(source).not.toBeChecked();await move('검토·확정');await click('전체 계획 검토');
  await expect(page.getByRole('button',{name:'회원용 계획 확정'})).toBeHidden();
  await page.locator('.review-findings li').filter({hasText:'읽힌 계획 확인 대기'}).getByRole('button',{name:'계획 항목 확인하기'}).click();
  await expect(source).toBeVisible();await move('회원 정보');
  if(!compact)await page.getByText('회원 정보 확인·수정',{exact:true}).click();
  await f('확인 시간 (분) 1').fill('4');await f('프로토콜 확인 상태').selectOption('confirmed');
  await move('검토·확정');await click('전체 계획 검토');
  const changes=page.locator('.rehab-changes');
  await expect(changes).toContainText('합성 구간 가');await expect(changes).toContainText('합성 구간 나');
  await expect(changes.getByText('5분 → 4분')).toBeVisible();
  await changes.getByText('연결 회차 확인').click();
  await expect(changes).toContainText('현재 초안 · 1회차 2026-12-31');
  await noOverflow(page);await changes.screenshot({path:info.outputPath('changes.png')});
  await move('계획·대안');
  await expect(page.locator('.order-difference')).toContainText('시간(분) 5 → 4');
  await apply();await source.check();await approve();
  await expect(output).toContainText('합성 구간 나');await expect(output).toContainText('4분');
  await expect(output).not.toContainText('합성 구간 가');await expect(output).not.toContainText('재활 지시 변경');
  await page.getByRole('button',{name:/확정본 1 ·/}).click();
  expect(await output.innerText()).toEqual(original);await noOverflow(page);
  await click('계획 상담으로 돌아가기');await move('검토·확정');
  await expect(changes).toHaveCount(0);
  await storageAction(page,'작업 저장');
  // Simulate a legacy working copy without a comparison record. Its finals stay intact.
  const {id,saved}=await olderWorkspace(page);
  saved.finals.reverse();
  delete saved.plan.sourceComparedWithOrders;
  await page.evaluate(({id,saved})=>localStorage.setItem(id,JSON.stringify(saved)),{id,saved});
  await page.reload();await storageAction(page,'저장한 운동계획');await expect(source).not.toBeChecked();
  await expect(page.getByText(/이전 초안에 현재 재활 지시와의 대조 기록이 없습니다/)).toBeVisible();
  await move('검토·확정');await expect(changes).toHaveCount(0);
  await move('회원 정보');
  if(!compact)await page.getByText('회원 정보 확인·수정',{exact:true}).click();
  await f('확인한 현재 단계').fill('합성 구간 다');
  await move('검토·확정');await expect(changes).toContainText('합성 구간 나 → 합성 구간 다');
});

async function recordChair(page:Page) {
  const f=(name:string)=>page.getByLabel(name,{exact:true});
  const click=(name:string)=>page.getByRole('button',{name,exact:true}).click();
  await f('우선 목표 / 케이스').selectOption('strength');
  await page.getByText('확인한 동작과 시작 분량 (선택)',{exact:true}).click();
  for(const name of ['확인한 저항운동만 사용','의자 앉았다 일어나기'])
    await page.getByRole('checkbox',{name,exact:true}).check();
  await click('의자 앉았다 일어나기 기록 추가');
  await expect(f('수행일')).toBeFocused();
  for(const [label,value] of Object.entries({'수행일':'2026-12-10','기록 출처':'내부 합성 기록 다람쥐','실제 세트':'3','실제 반복 (회)':'8','실제 휴식 (초)':'90'}))await f(label).fill(value);
  await click('실제 수행량을 시작량으로 선택');
}

for(const width of [390,768,1440])test(width+'px 동작별 시작량 · 선택과 정정, 초과 복구, 저장·재검토 후 선택한 판 출력',async({page},info)=>{
  await page.setViewportSize({width,height:900});page.setDefaultTimeout(7000);
  await member(page,'new');
  const click=(name:string)=>page.getByRole('button',{name,exact:true}).click();
  const f=(name:string)=>page.getByLabel(name,{exact:true});
  const compact=await page.getByRole('navigation',{name:'정보 입력 이동'}).isVisible();
  await f('계획 기간 (주)').fill('1');
  if(compact)await panel(page,'setup','회원 정보');
  await f('주당 가능 횟수').fill('1');
  await recordChair(page);
  await f('실제 휴식 (초)').fill('120');
  await expect(f('시작 세트')).toHaveCount(0);
  await click('실제 수행량을 시작량으로 선택');
  await f('시작 반복 (회)').fill('7');
  await f('확인 상태 · 기본 정보·환경').selectOption('confirmed');
  await f('회당 가능 시간 (분)').fill('9');
  await f('확인 상태 · 기본 정보·환경').selectOption('confirmed');
  if(compact)await panel(page,'setup','계획 준비');
  await click('운동계획 초안 만들기');await expect(page.getByRole('alert')).toContainText('9분을 넘습니다');
  if(compact)await panel(page,'setup','회원 정보');
  await f('시작 세트').fill('2');await f('시작 휴식 (초)').fill('90');
  await expect(f('실제 세트')).toHaveValue('3');
  await noOverflow(page);await page.locator('.resistance-record').screenshot({path:info.outputPath('start.png')});
  await f('확인 상태 · 기본 정보·환경').selectOption('confirmed');
  if(compact)await panel(page,'setup','계획 준비');
  await click('운동계획 초안 만들기');await storageAction(page,'작업 저장');await page.reload();await storageAction(page,'저장한 운동계획');
  if(compact)await panel(page,'work','계획·대안');
  const basis=page.locator('.plan-basis');await basis.locator('summary').click();
  await expect(basis).toContainText('시작량 일치');await expect(basis).toContainText('2세트 × 7회 · 휴식 90초');
  await basis.screenshot({path:info.outputPath('current.png')});
  if(compact)await panel(page,'work','검토·확정');
  await click('전체 계획 검토');await f('계획 확인자').fill('합성 확인자');
  await page.getByRole('checkbox',{name:/실행량·제한·부하/}).check();
  await click('회원용 계획 확정');
  const out=page.locator('.member-output');
  await expect(out).toContainText('2세트 × 7회');await expect(out).toContainText('90초');
  await expect(out).not.toContainText('다람쥐');await noOverflow(page);
  const file=page.waitForEvent('download');await click('PDF 파일 받기');
  const path=info.outputPath('start.pdf');await (await file).saveAs(path);await checkPrintSource(page,path);
});

for(const width of [390,768,1440])test(width+'px 최근 주간 구성 · 0회와 희망 횟수, 동작별 주 경계와 준비 시간 대조',async({page},info)=>{
  await page.setViewportSize({width,height:940});page.setDefaultTimeout(7000);
  await member(page,'new');
  const click=(name:string)=>page.getByRole('button',{name,exact:true}).click();
  const f=(name:string)=>page.getByLabel(name,{exact:true});
  const compact=await page.getByRole('navigation',{name:'정보 입력 이동'}).isVisible();
  if(compact)await panel(page,'setup','회원 정보');
  await f('주당 가능 횟수').fill('3');
  await recordChair(page);
  await page.getByText('최근 7일 운동·희망 일정 (선택)',{exact:true}).click();
  await f('최근 7일 운동 횟수').fill('0');await f('최근 7일의 마지막 날').fill('2026-12-11');
  await f('확인 상태 · 기본 정보·환경').selectOption('confirmed');
  if(compact)await panel(page,'setup','계획 준비');
  await click('운동계획 초안 만들기');await expect(page.getByRole('alert')).toContainText('0회');
  if(compact)await panel(page,'setup','회원 정보');
  await f('최근 7일 운동 횟수').fill('1');await f('희망 횟수 (주당)').fill('2');
  await f('희망 시간 이내 (회당 분)').fill('25');await f('확인 상태 · 기본 정보·환경').selectOption('confirmed');
  if(compact)await panel(page,'setup','계획 준비');
  await click('운동계획 초안 만들기');await storageAction(page,'작업 저장');await page.reload();await storageAction(page,'저장한 운동계획');
  if(compact)await panel(page,'work','계획·대안');
  await openSchedule(page);
  await click('기간');const period=page.locator('.period-comparison');
  await period.locator('summary').click();const last=period.locator('.period-week').last();
  await expect(last).toContainText('최근 7일 1회');await expect(last).toContainText('희망 2회');
  await expect(last).toContainText('6세트');await expect(last).toContainText('날짜 간격 4일');
  await expect(last).toContainText('여유');
  await noOverflow(page);await last.screenshot({path:info.outputPath('week.png')});
  await last.getByRole('button').first().click();await expect(f('세션 날짜')).toHaveValue('2027-01-06');
  if(!await f('세트').isVisible())await page.locator('.exercise-card').nth(1).locator('summary').first().click();
  await openRecord(page.locator('.exercise-card').nth(1));
  await f('세트').fill('2');await expect(last).toContainText('5세트');
  if(compact)await panel(page,'work','검토·확정');
  await click('전체 계획 검토');await expect(page.locator('.review-findings')).toContainText('최근 운동 횟수보다 많음');
  await f('계획 확인자').fill('합성 확인자');await page.getByRole('checkbox',{name:/실행량·제한·부하/}).check();
  await click('회원용 계획 확정');await expect(page.locator('.member-output')).toContainText('2세트 × 8회');await noOverflow(page);
  if(width===390){
    const file=page.waitForEvent('download');await click('PDF 파일 받기');
    const path=info.outputPath('weekly.pdf');await (await file).saveAs(path);await checkPrintSource(page,path);
  }
});

for (const width of [390, 768, 1440]) for (const route of ['직접 수정','비교와 되돌리기',...(width===390?['한 세트 휴식']:[])])
test(width+'px 기존 계획 · 선택한 시작량 '+route+' 후 원문 재대조와 저장·복구·확정', async ({page}, info) => {
  await page.setViewportSize({width, height:900});
  await member(page,'import');
  const field = (name:string) => page.getByLabel(name,{exact:true});
  const button = (name:string) => page.getByRole('button',{name,exact:true});
  const compact = await page.getByRole('navigation',{name:'정보 입력 이동'}).isVisible();
  const move = async (name:string) => { if (compact) await panel(page,'work',name); };
  const single=route==='한 세트 휴식';
  const original = single?'2026-12-30\n의자 앉았다 일어나기 1세트 8회; 휴식 30초':'2026-12-30\n의자 앉았다 일어나기 2세트 5회; 휴식 60초';
  const source = page.getByRole('checkbox',{name:/원문과 일정/});
  const exercise = page.locator('.exercise-card');
  const finding = page.locator('.review-findings li').filter({hasText:'선택한 시작량과 다름'});
  const openExercise = finding.getByRole('button',{name:'해당 운동 보기',exact:true});
  const option = page.locator('.alternative-card');
  const checkDose = async (sets:string, reps:string, rest:string) => {
    await expect(field('세트')).toHaveValue(sets);
    await expect(field('세트당 반복')).toHaveValue(reps);
    await expect(field('세트 사이 휴식 (초)')).toHaveValue(rest);
  };
  const apply = async () => {
    await option.getByRole('button',{name:'적용하고 상담 계속'}).click();
    await expect(source).not.toBeChecked();
    await expect(page.locator('.source-review pre')).toHaveText(original);
    await checkDose('3','8','90');
  };

  await field('계획 기간 (주)').fill('1');
  if (compact) await panel(page,'setup','회원 정보');
  await recordChair(page);
  if(single)await field('시작 세트').fill('1');
  await field('확인 상태 · 기본 정보·환경').selectOption('confirmed');
  if (compact) await panel(page,'setup','계획 준비');
  await field('기존 계획 원문').fill(original);
  await button('원문 읽고 확인하기').click();
  await expect(exercise).toHaveCount(1);
  await expect(field('세션 날짜')).toHaveValue('2026-12-30');
  await expect(field('운동 이름')).toHaveValue('의자 앉았다 일어나기');
  await expect(field('필요 장비')).toHaveValue('의자');
  if(single)await checkDose('1','8','30');else await checkDose('2','5','60');
  for (const [name,value] of Object.entries({
    '운동 목적':'하체 밀기', '강도·척도':'자각적 노력 0~10 중 3',
    '부하 또는 현장 부하 결정 방법':'추가 중량 없이 체중만 사용',
    '수행 설명':'고정한 의자에 앉았다가 천천히 일어납니다.',
    '조절·중단·재확인 조건':'불편하면 중단하고 담당자와 다시 확인하세요.',
  })) {
    await expect(field(name)).toHaveValue('');
    await field(name).fill(value);
  }
  await source.check();
  await exercise.locator('summary').first().click();
  await expect(field('세트')).toBeHidden();
  await move('검토·확정');
  await button('전체 계획 검토').click();
  await expect(finding).toContainText('의자 앉았다 일어나기');
  if(single) {
    await openExercise.click();
    await button('선택한 시작량과 비교').click();
    await expect(option.locator('.impact-exercise')).toContainText('30초 × 0회 → 90초 × 0회');
    return;
  }
  await expect(finding).toContainText('2세트 × 5회 · 휴식 60초');
  await expect(finding).toContainText('3세트 × 8회 · 휴식 90초');
  await openExercise.click();
  await expect(exercise).toBeFocused();
  await expect(field('세트')).toBeVisible();
  if (route==='직접 수정') {
    await field('세트').fill('3');
    await field('세트당 반복').fill('8');
    await field('세트 사이 휴식 (초)').fill('90');
    await expect(source).not.toBeChecked();
  } else {
    await button('선택한 시작량과 비교').click();
    await expect(option).toHaveCount(1);
    await expect(option.locator('.impact-exercise')).toContainText('2세트 × 5회 → 3세트 × 8회');
    await expect(option.locator('.impact-exercise')).toContainText('60초 × 1회 → 90초 × 2회');
    const weekly = option.locator('.impact-scope').filter({hasText:'계획 1주차 합계'});
    await expect(weekly).toContainText('2 → 3세트');
    await expect(weekly).toContainText('1분 30초 → 4분 12초');
    await expect(option).toContainText('적용 후 원문을 다시 대조하세요.');
    await checkDose('2','5','60');
    await noOverflow(page);
    await option.screenshot({path:info.outputPath('compare.png')});
    await apply();
    await move('검토·확정');
    await expect(page.locator('.review-findings')).toContainText('읽힌 계획 확인 대기');
    await expect(finding).toHaveCount(0);
    await expect(field('계획 확인자')).toBeHidden();
    await expect(page.getByRole('checkbox',{name:/실행량·제한·부하/})).toHaveCount(0);
    await expect(button('회원용 계획 확정')).toBeHidden();
    await move('계획·대안');
    await button('대안 적용 전으로 되돌리고 재검토').click();
    await expect(source).toBeChecked();
    await checkDose('2','5','60');
    await move('검토·확정');
    await expect(finding).toHaveCount(1);
    await openExercise.click();
    await button('선택한 시작량과 비교').click();
    await apply();
  }
  await source.check();
  await storageAction(page,'작업 저장');
  await page.reload();
  await storageAction(page,'저장한 운동계획');
  await expect(source).toBeChecked();
  await expect(page.locator('.source-review pre')).toHaveText(original);
  await checkDose('3','8','90');
  await move('검토·확정');
  await expect(button('회원용 계획 확정')).toBeHidden();
  await button('전체 계획 검토').click();
  await expect(finding).toHaveCount(0);
  await field('계획 확인자').fill('합성 확인자');
  await page.getByRole('checkbox',{name:/실행량·제한·부하/}).check();
  await button('회원용 계획 확정').click();
  const output = page.locator('.member-output');
  for (const value of ['2026-12-30','의자 앉았다 일어나기','3세트 × 8회','90초','불편하면 중단하고 담당자와 다시 확인하세요.'])
    await expect(output).toContainText(value);
  await expect(output).not.toContainText('2세트');
  await expect(output).not.toContainText('다람쥐');
  await noOverflow(page);
  if (width === 390 && route!=='직접 수정') {
    const file = page.waitForEvent('download');
    await button('PDF 파일 받기').click();
    const path = info.outputPath('imported.pdf');
    await (await file).saveAs(path);
    await checkPrintSource(page,path);
  }
});

for(const width of [390,768,1440])test(width+'px 유산소 연장 보류 · 남는 시간 대조 후 목표 정정과 재검토',async({page},info)=>{
  await page.setViewportSize({width,height:940});
  await member(page,'new');
  await page.getByLabel('계획 기간 (주)',{exact:true}).fill('1');
  const click=(name:string)=>page.getByRole('button',{name,exact:true}).click();
  const field=(name:string)=>page.getByLabel(name,{exact:true});
  const compact=await page.getByRole('navigation',{name:'정보 입력 이동'}).isVisible();
  if(compact)await panel(page,'setup','회원 정보');
  await field('우선 목표 / 케이스').selectOption('body_composition');
  await field('회당 가능 시간 (분)').fill('45');
  await field('확인 상태 · 기본 정보·환경').selectOption('confirmed');
  if(compact)await panel(page,'setup','계획 준비');
  await click('운동계획 초안 만들기');
  await openAlternatives(page);
  await click('유산소 늘리기');
  await expect(field('자동 대안 기준')).toHaveValue('extend_aerobic');
  await field('바꾸려는 이유').fill('걷기 연장 가능한 시간 비교');
  await field('최대 추가 유산소 시간 (분)').fill('2.5');
  await field('대안 목표 시간 (분 이하)').fill('20');
  const result=page.locator('.alternative-results');
  await expect(result).toContainText('적용 상한 20분');
  await expect(result).toContainText('30초 이상 늘릴 여유가 없습니다');
  await noOverflow(page);
  await result.screenshot({path:info.outputPath('room.png')});
  await field('대안 목표 시간 (분 이하)').fill('45');
  await expect(result).not.toContainText('적용 상한 20분');
  await click('적용하고 검토로 이동');
  await expect(page.locator('#work-review')).toBeVisible();
  await expect(page.getByText('현재 버전 검토 완료',{exact:true})).toBeVisible();
  await field('계획 확인자').fill('합성 확인자');
  await page.getByRole('checkbox',{name:/실행량·제한·부하/}).check();
  await click('회원용 계획 확정');
  await expect(page.locator('.member-output')).toContainText('22분 30초');
  await noOverflow(page);
  if(width===390){
    const file=page.waitForEvent('download');await click('PDF 파일 받기');
    const path=info.outputPath('aerobic.pdf');await (await file).saveAs(path);await checkPrintSource(page,path);
  }
});

for(const width of [390,768,1440])test(width+'px 시작량 직접 합의 · 과거 수치 없이 저장 복구·누락 차단·확정',async({page},info)=>{
  await page.setViewportSize({width,height:940});page.setDefaultTimeout(6000);
  await member(page,'new');
  const click=(name:string)=>page.getByRole('button',{name,exact:true}).click();
  const f=(name:string)=>page.getByLabel(name,{exact:true});
  const compact=await page.getByRole('navigation',{name:'정보 입력 이동'}).isVisible();
  await f('계획 기간 (주)').fill('1');
  if(compact)await panel(page,'setup','회원 정보');
  await f('주당 가능 횟수').fill('1');
  await f('우선 목표 / 케이스').selectOption('strength');
  const settings=page.getByText('확인한 동작과 시작 분량 (선택)',{exact:true});
  await settings.click();
  for(const name of ['확인한 저항운동만 사용','의자 앉았다 일어나기'])
    await page.getByRole('checkbox',{name,exact:true}).check();
  await click('의자 앉았다 일어나기 시작량 직접 입력');
  await expect(f('수행일')).toHaveCount(0);await expect(f('실제 세트')).toHaveCount(0);
  await f('시작 세트').fill('2');await f('시작 반복 (회)').fill('6');
  await f('확인 상태 · 기본 정보·환경').selectOption('confirmed');
  if(compact)await panel(page,'setup','계획 준비');
  await click('운동계획 초안 만들기');await expect(page.getByRole('alert')).toContainText('휴식');
  await storageAction(page,'작업 저장');await page.reload();await storageAction(page,'저장한 운동계획');
  if(compact)await panel(page,'setup','회원 정보');
  await openMemberSections(page,'training','check');
  if(!await f('시작 세트').isVisible())await settings.click();
  await expect(f('시작 세트')).toHaveValue('2');await expect(f('시작 휴식 (초)')).toHaveValue('');
  await f('시작 휴식 (초)').fill('75');
  await expect(f('확인 상태 · 기본 정보·환경')).toBeVisible();
  await f('확인 상태 · 기본 정보·환경').selectOption('confirmed');
  await noOverflow(page);
  await page.locator('.resistance-record').screenshot({path:info.outputPath('agreed.png')});
  if(compact)await panel(page,'setup','계획 준비');
  await click('운동계획 초안 만들기');
  const basis=page.locator('.plan-basis');await basis.locator('summary').click();
  await expect(basis).toContainText('직접 합의');
  await expect(basis).toContainText('2세트 × 6회 · 휴식 75초');
  if(compact)await panel(page,'work','검토·확정');
  await click('전체 계획 검토');await f('계획 확인자').fill('합성 확인자');
  await page.getByRole('checkbox',{name:/실행량·제한·부하/}).check();
  await click('회원용 계획 확정');
  const out=page.locator('.member-output');
  await expect(out).toContainText('2세트 × 6회');await expect(out).toContainText('75초');
  await expect(out).not.toContainText('직접 합의');await noOverflow(page);
  if(width===390){
    const file=page.waitForEvent('download');await click('PDF 파일 받기');
    const path=info.outputPath('agreed.pdf');await (await file).saveAs(path);await checkPrintSource(page,path);
  }
});

for (const width of [390, 768, 1440]) test(width+'px 기존 계획 교체 · 새 동작과 장비에 직접 합의한 시작량을 대조하고 확정', async ({page},info) => {
  await page.setViewportSize({width,height:940});
  await member(page,'import');
  const field = (name:string) => page.getByLabel(name,{exact:true});
  const click = (name:string) => page.getByRole('button',{name,exact:true}).click();
  const compact = await page.getByRole('navigation',{name:'정보 입력 이동'}).isVisible();
  const source = page.getByRole('checkbox',{name:/원문과 일정/});
  const original = '2026-12-30\n맨몸 스쿼트 2세트 5회; 휴식 60초';
  await field('계획 기간 (주)').fill('1');
  if (compact) await panel(page,'setup','회원 정보');
  await field('우선 목표 / 케이스').selectOption('strength');
  await page.getByText('확인한 동작과 시작 분량 (선택)',{exact:true}).click();
  for (const name of ['확인한 저항운동만 사용','맨몸 스쿼트','의자 앉았다 일어나기'])
    await page.getByRole('checkbox',{name,exact:true}).check();
  await click('의자 앉았다 일어나기 시작량 직접 입력');
  await field('시작 세트').fill('3');
  await field('시작 반복 (회)').fill('7');
  await field('시작 휴식 (초)').fill('75');
  await field('확인 상태 · 기본 정보·환경').selectOption('confirmed');
  if (compact) await panel(page,'setup','계획 준비');
  await field('기존 계획 원문').fill(original);
  await click('원문 읽고 확인하기');
  await expect(field('운동 이름')).toHaveValue('맨몸 스쿼트');
  for (const [name,value] of Object.entries({
    '운동 목적':'하체 밀기', '강도·척도':'자각적 노력 0~10 중 3',
    '부하 또는 현장 부하 결정 방법':'체중만 사용',
    '수행 설명':'편안한 범위에서 무릎과 엉덩관절을 굽혔다 폅니다.',
    '조절·중단·재확인 조건':'불편하면 중단하고 담당자와 확인합니다.',
  })) await field(name).fill(value);
  await source.check();
  await click('운동 대안 비교');
  await field('바꿀 장비 (선택)').selectOption('의자');
  await field('바꾸려는 이유').fill('합의한 의자 동작으로 교체');
  await expect(page.locator('.alternative-card')).toHaveCount(1);
  await field('바꾸려는 이유').fill('');
  await expect(page.locator('.alternative-results')).toHaveCount(0);
  await field('바꾸려는 이유').fill('의자 동작으로 교체');
  const option = page.locator('.alternative-card');
  await expect(option).toHaveCount(1);
  await expect(option).toContainText('맨몸 스쿼트 → 의자 앉았다 일어나기');
  await expect(option).toContainText('교체 운동의 시작량 · 3세트 × 7회 · 휴식 75초 · 의자');
  await expect(option.locator('.impact-exercise')).toContainText('2세트 × 5회 → 3세트 × 7회');
  await expect(option.locator('.impact-exercise')).toContainText('60초 × 1회 → 75초 × 2회');
  if(width===1440){
    await click('차이와 장단점 묻기');
    await click('이 대안 선택');
    const modal=page.getByRole('dialog',{name:/적용 전 확인/});
    await expect(modal).toContainText('2026-12-30 회차');
    await expect(modal).toContainText('의자 앉았다 일어나기 (의자)');
    await expect(modal).toContainText('선택한 시작량 반영 · 3세트 × 7회 · 휴식 75초');
    await click('돌아가기');
    await click('차이와 장단점 묻기');
  }
  await expect(option.locator('.impact-scope').filter({hasText:'계획 1주차 합계'})).toContainText('1분 30초 → 3분 33초');
  await expect(field('세트당 반복')).toHaveValue('5');
  await expect(source).toBeChecked();
  await noOverflow(page);
  await option.screenshot({path:info.outputPath('swap.png')});
  await click('적용하고 검토로 이동');
  await expect(source).not.toBeChecked();
  await expect(page.locator('.source-review pre')).toHaveText(original);
  await expect(field('운동 이름')).toHaveValue('의자 앉았다 일어나기');
  await expect(field('필요 장비')).toHaveValue('의자');
  await expect(field('세트')).toHaveValue('3');
  await expect(field('세트당 반복')).toHaveValue('7');
  await expect(field('세트 사이 휴식 (초)')).toHaveValue('75');
  if (compact) await panel(page,'work','검토·확정');
  const review = page.locator('.review-findings');
  await expect(review).toContainText('읽힌 계획 확인 대기');
  await review.getByRole('button',{name:'계획 항목 확인하기',exact:true}).click();
  await source.check();
  await expect(page.locator('#work-review')).toBeVisible();
  await expect(page.locator('.review-status')).toHaveText('현재 버전 검토 완료');
  await expect(review).not.toContainText('선택한 시작량과 다름');
  await field('계획 확인자').fill('합성 확인자');
  await page.getByRole('checkbox',{name:/실행량·제한·부하/}).check();
  await click('회원용 계획 확정');
  const output = page.locator('.member-output');
  for (const value of ['2026-12-30','의자 앉았다 일어나기','3세트 × 7회','75초']) await expect(output).toContainText(value);
  await expect(output).not.toContainText('맨몸 스쿼트');
  await expect(output).not.toContainText('2세트 × 5회');
  await noOverflow(page);
  if (width === 390) {
    const file = page.waitForEvent('download');
    await click('PDF 파일 받기');
    const path = info.outputPath('swap.pdf');
    await (await file).saveAs(path);
    await checkPrintSource(page,path);
  }
});

for(const width of [390,768,1440])test(width+'px 메모 합의 · 대조 전 보류, 연결과 저장 복구 후 확정',async({page},info)=>{
  await page.setViewportSize({width,height:940});page.setDefaultTimeout(6000);
  await member(page,'new');
  const click=(name:string)=>page.getByRole('button',{name,exact:true}).click();
  const f=(name:string)=>page.getByLabel(name,{exact:true});
  const compact=await page.getByRole('navigation',{name:'정보 입력 이동'}).isVisible();
  await f('계획 기간 (주)').fill('1');
  if(compact)await panel(page,'setup','회원 정보');
  await f('주당 가능 횟수').fill('1');
  await f('우선 목표 / 케이스').selectOption('strength');
  await page.getByText('확인한 동작과 시작 분량 (선택)',{exact:true}).click();
  for(const name of ['확인한 저항운동만 사용','의자 앉았다 일어나기'])
    await page.getByRole('checkbox',{name,exact:true}).check();
  const memo=f('내용 · 기본 정보·환경');
  await memo.fill('이번 합의 · 의자 앉았다 일어나기(의자) 2세트 × 6회, 휴식 75.5초.');
  await expect(page.locator('.memo-dose')).toContainText('75.5초');
  await expect(page.getByRole('button',{name:/원문 확인 후/})).toHaveCount(0);
  await memo.fill('이번 합의 · 의자 앉았다 일어나기(의자) 2세트 × 6회, 휴식 75초');
  await f('확인 상태 · 기본 정보·환경').selectOption('confirmed');
  if(compact)await panel(page,'setup','계획 준비');
  await click('운동계획 초안 만들기');
  const card=page.locator('.memo-dose');await expect(card).toBeFocused();
  await card.screenshot({path:info.outputPath('memo.png')});
  await click('원문 확인 후 의자 앉았다 일어나기 시작량 연결');
  await expect(card).toContainText('시작량과 일치');await noOverflow(page);
  await storageAction(page,'작업 저장');await page.reload();await storageAction(page,'저장한 운동계획');
  if(compact)await panel(page,'setup','계획 준비');
  await click('운동계획 초안 만들기');
  if(compact)await panel(page,'work','검토·확정');
  await click('전체 계획 검토');await f('계획 확인자').fill('합성 확인자');
  await page.getByRole('checkbox',{name:/실행량·제한·부하/}).check();
  await click('회원용 계획 확정');
  const out=page.locator('.member-output');
  await expect(out).toContainText('75초');await expect(out).not.toContainText('이번 합의');await noOverflow(page);
});

for(const width of [390,768,1440])test(width+'px 두 문장 합의 · 원문 수정과 각각 연결 후 확정',async({page},info)=>{
  await page.setViewportSize({width,height:950});page.setDefaultTimeout(6000);
  await member(page,'new');
  const click=(name:string)=>page.getByRole('button',{name,exact:true}).click();
  const field=(name:string)=>page.getByLabel(name,{exact:true});
  const compact=await page.getByRole('navigation',{name:'정보 입력 이동'}).isVisible();
  await field('계획 기간 (주)').fill('1');
  if(compact)await panel(page,'setup','회원 정보');
  await field('우선 목표 / 케이스').selectOption('strength');
  await page.getByText('확인한 동작과 시작 분량 (선택)',{exact:true}).click();
  for(const name of ['확인한 저항운동만 사용','의자 앉았다 일어나기','버드독'])
    await page.getByRole('checkbox',{name,exact:true}).check();
  const source=field('내용 · 기본 정보·환경');
  const first='이번 합의 · 의자 앉았다 일어나기 2세트 × 8회, 휴식 96초.';
  await source.fill(first+'\n버드독 1세트 × 4회.');
  await field('확인 상태 · 기본 정보·환경').selectOption('confirmed');
  await click('원문 확인 후 의자 앉았다 일어나기 시작량 연결');
  if(compact)await panel(page,'setup','계획 준비');
  await click('운동계획 초안 만들기');
  const group=page.locator('.memo-dose');
  await expect(group).toContainText('해석 보류');
  await group.screenshot({path:info.outputPath('missing.png')});
  await click('기본 정보·환경 원문 수정');
  await expect(source).toBeFocused();
  expect(await source.evaluate((e:HTMLTextAreaElement)=>e.value.slice(e.selectionStart,e.selectionEnd))).toBe('버드독 1세트 × 4회');
  await source.fill(first+' 버드독 1세트 × 4회, 휴식 77초.');
  await field('확인 상태 · 기본 정보·환경').selectOption('confirmed');
  await click('원문 확인 후 버드독 시작량 연결');
  await expect(group).toContainText('2/2건 일치');
  const original=await source.inputValue();
  await source.fill(original+' 일정은 추후에 논의.');
  await click('운동량·제한 지시가 없는 참고 문장으로 확인');
  await expect(group).toContainText('3/3건 일치');
  await storageAction(page,'작업 저장');await page.reload();await storageAction(page,'저장한 운동계획');
  if(compact)await panel(page,'setup','회원 정보');
  await openMemberSections(page,'training','check');
  await page.locator('.member-check .record-panel > summary').filter({hasText:'기본 정보·환경'}).click();
  await expect(group).toContainText('3/3건 일치');
  await source.fill(original);
  await expect(group).toContainText('2/2건 일치');
  await noOverflow(page);
  if(compact)await panel(page,'setup','계획 준비');
  await click('운동계획 초안 만들기');
  if(compact)await panel(page,'work','검토·확정');
  await click('전체 계획 검토');await field('계획 확인자').fill('합성 지도자');
  await page.getByRole('checkbox',{name:/실행량·제한·부하/}).check();
  await click('회원용 계획 확정');
  const out=page.locator('.member-output');
  for(const text of ['버드독','1세트 × 4회','2세트 × 8회','96초'])await expect(out).toContainText(text);
  await expect(out).not.toContainText('이번 합의');
  await noOverflow(page);
  if(width===390){
    const pending=page.waitForEvent('download');await click('PDF 파일 받기');
    const file=info.outputPath('memo.pdf');await (await pending).saveAs(file);await checkPrintSource(page,file);
  }
});

for (const width of [390,768,1440]) test(width+'px 유산소 메모 · 상한 초과 후 직접 정정',async({page})=>{
  await page.setViewportSize({width,height:900});
  await member(page,'new');
  const compact=await page.getByRole('navigation',{name:'정보 입력 이동'}).isVisible();
  const click=(name:string)=>page.getByRole('button',{name,exact:true}).click();
  if(compact) await panel(page,'setup','회원 정보');
  await page.getByLabel('내용 · 기본 정보·환경',{exact:true}).fill('걷기 회차당 최대 4분');
  await page.locator('.resistance-settings summary').click();
  await page.getByLabel('현재 수행을 확인한 유산소 운동 (선택)').selectOption('walk');
  const start=page.getByLabel('합의한 회당 유산소 시작 시간 (분)');
  await start.fill('9');
  await page.getByLabel("확인 상태 · 기본 정보·환경",{exact:true}).selectOption("confirmed");
  if(compact) await panel(page,'setup','계획 준비');
  await click('운동계획 초안 만들기');
  await expect(page.getByText(/최대 4분.*합계 9분/).first()).toBeVisible();
  await noOverflow(page);
  if(compact) await panel(page,'setup','회원 정보');
  await expect(start).toHaveValue('9');
  await start.fill('4');
  await page.getByLabel("확인 상태 · 기본 정보·환경",{exact:true}).selectOption("confirmed");
  if(compact) await panel(page,'setup','계획 준비');
  await click('운동계획 초안 만들기');
  if(compact) await panel(page,'work','검토·확정');
  await click('전체 계획 검토');
  await expect(page.getByLabel('계획 확인자')).toBeVisible();
});

for(const width of [390,768,1440])test(width+'px 과거 기록 뒤 변경 · 새 지시 원문 대조와 두 판 확정',async({page},info)=>{
  await page.setViewportSize({width,height:930});page.setDefaultTimeout(6000);
  await member(page,'new');
  const click=(name:string)=>page.getByRole('button',{name,exact:true}).click();
  const field=(name:string)=>page.getByLabel(name,{exact:true});
  const compact=await page.getByRole('navigation',{name:'정보 입력 이동'}).isVisible();
  const move=async(name:string)=>{if(compact) await panel(page,'setup',name);};
  const approve=async()=>{
    await move('계획 준비');await click('운동계획 초안 만들기');
    if(compact)await panel(page,'work','검토·확정');
    await click('전체 계획 검토');await field('계획 확인자').fill('합성 확인자');
    await page.getByRole('checkbox',{name:/실행량·제한·부하/}).check();
    await click('회원용 계획 확정');
  };
  await field('계획 기간 (주)').fill('1');
  await move('회원 정보');
  await field('우선 목표 / 케이스').selectOption('strength');
  await page.locator('.resistance-settings summary').click();
  for(const name of ['확인한 저항운동만 사용','버드독'])await page.getByRole('checkbox',{name,exact:true}).check();
  const memo=field('내용 · 기본 정보·환경');
  const confirm=()=>field('확인 상태 · 기본 정보·환경').selectOption('confirmed');
  const previous='버드독 1세트 × 4회, 휴식 77초', changed='버드독 1세트 × 3회, 휴식 85초';
  await memo.fill('이번 합의 · '+previous);await confirm();
  await click('원문 확인 후 버드독 시작량 연결');await approve();
  const out=page.locator('.member-output');
  await expect(out).toContainText('1세트 × 4회');
  await page.getByRole('button',{name:'계획 조건',exact:true}).click();await move('회원 정보');
  await openMemberSections(page,'check');
  await page.locator('.member-check .record-panel > summary').filter({hasText:'기본 정보·환경'}).click();
  const history='지난주 '+previous+'.\n';
  const current='오늘부터 '+changed+'로 확정';
  await memo.fill(history+current+'.');await confirm();await move('계획 준비');
  await click('운동계획 초안 만들기');
  const check=page.locator('.memo-dose');
  await expect(check).toBeFocused();await expect(check).toContainText(current);
  await check.screenshot({path:info.outputPath('held.png')});
  await click('기본 정보·환경 원문 수정');
  expect(await memo.evaluate((e:HTMLTextAreaElement)=>e.value.slice(e.selectionStart,e.selectionEnd))).toBe(current);
  await memo.fill(history+'이번 합의 · '+changed+'.');await confirm();
  await expect(check).toContainText('상충');await click('원문 확인 후 버드독 시작량 연결');
  await approve();
  await expect(out).toContainText('1세트 × 3회');await expect(out).not.toContainText('77초');
  if(width===390){
    const pending=page.waitForEvent('download');await click('PDF 파일 받기');
    const pdf=info.outputPath('updated.pdf');await (await pending).saveAs(pdf);await checkPrintSource(page,pdf);
  }
  await page.getByRole('button',{name:/확정본 1 ·/}).click();
  await expect(out).toContainText('1세트 × 4회');
  await noOverflow(page);
});

for(const width of [390,768,1440])test(width+'px 연속 운동일 · 확인한 네 목적을 이틀에 나눠 확정한다',async({page},info)=>{
  await page.setViewportSize({width,height:930});page.setDefaultTimeout(6000);
  await member(page,'new');
  const click=(name:string)=>page.getByRole('button',{name,exact:true}).click();
  const field=(name:string)=>page.getByLabel(name,{exact:true});
  const compact=await page.getByRole('navigation',{name:'정보 입력 이동'}).isVisible();
  await field('계획 기간 (주)').fill('1');
  if(compact)await panel(page,'setup','회원 정보');
  await field('우선 목표 / 케이스').selectOption('strength');
  await page.getByText('운동 가능 요일 · 미지정',{exact:true}).click();
  for(const day of ['수','목'])await click(day+'요일 가능');
  await page.locator('.resistance-settings summary').click();
  const names=['맨몸 스쿼트','힙 브리지','벽 밀기','버드독'];
  for(const name of ['확인한 저항운동만 사용',...names])await page.getByRole('checkbox',{name,exact:true}).check();
  await field('확인 상태 · 기본 정보·환경').selectOption('confirmed');
  if(compact)await panel(page,'setup','계획 준비');
  await click('운동계획 초안 만들기');
  const basis=page.locator('.plan-basis');
  await basis.locator('summary').click();await expect(basis).toContainText('연속 운동일');
  await noOverflow(page);
  if(compact)await panel(page,'work','검토·확정');
  await click('전체 계획 검토');await field('계획 확인자').fill('합성 확인자');
  await page.getByRole('checkbox',{name:/실행량·제한·부하/}).check();
  await click('회원용 계획 확정');
  const out=page.locator('.member-output');
  for(const name of names)await expect(out).toContainText(name);
  await expect(out).toContainText('2세트 × 6회');
  await noOverflow(page);
  if(width===390){
    const pending=page.waitForEvent('download');await click('PDF 파일 받기');
    const pdf=info.outputPath('split.pdf');await (await pending).saveAs(pdf);await checkPrintSource(page,pdf);
  }
});

for(const width of [390,768,1440])test(width+'px 수행 기록 초과 · 시작량을 대조해 재작성하고 확정한다',async({page},info)=>{
  await page.setViewportSize({width,height:930});page.setDefaultTimeout(5000);
  await member(page,'new');
  const click=(name:string)=>page.getByRole('button',{name,exact:true}).click();
  const f=(name:string)=>page.getByLabel(name,{exact:true});
  const compact=await page.getByRole('navigation',{name:'정보 입력 이동'}).isVisible();
  await f('계획 기간 (주)').fill('1');
  if(compact)await panel(page,'setup','회원 정보');
  await recordChair(page);
  await f('실제 세트').fill('1');await f('실제 반복 (회)').fill('3');await f('실제 휴식 (초)').fill('131');
  const generate=async(edit=false)=>{
    if(compact)await panel(page,'setup','계획 준비');
    await click('운동계획 초안 만들기');
    if(edit){
      const card=page.locator('.exercise-card').filter({has:page.getByText('의자 앉았다 일어나기',{exact:true})});
      if(await card.getAttribute('open')===null)await card.locator('summary').click();
      const reps=card.getByLabel('세트당 반복',{exact:true});
      await expect(reps).toHaveValue('3');
      await expect(card.getByLabel('세트 사이 휴식 (초)',{exact:true})).toHaveValue('131');
      await openRecord(card);
      await reps.fill('6');
    }
    if(compact)await panel(page,'work','검토·확정');
    await click('전체 계획 검토');
  };
  const confirm=()=>f('확인 상태 · 기본 정보·환경').selectOption('confirmed');
  await confirm();await generate(true);
  const issue=page.locator('.review-findings li').filter({hasText:'수행 기록보다 많은 시작량'});
  await expect(issue).toContainText('1세트 × 3회');await expect(issue).toContainText('합계 6회');
  await noOverflow(page);await issue.screenshot({path:info.outputPath('review.png')});
  await issue.getByRole('button',{name:'회원 조건 확인하기'}).click();
  await click('실제 수행량을 시작량으로 선택');await f('시작 반복 (회)').fill('4');
  await f('시작 휴식 (초)').fill('129');await confirm();
  await page.getByRole('button',{name:'계획 조건',exact:true}).click();
  await generate();await expect(issue).toHaveCount(0);
  await f('계획 확인자').fill('합성 확인자');await page.getByRole('checkbox',{name:/실행량·제한·부하/}).check();
  await click('회원용 계획 확정');
  const out=page.locator('.member-output');
  await expect(out).toContainText('1세트 × 4회');await expect(out).toContainText('129초');
  await expect(out).not.toContainText('131초');await noOverflow(page);
  if(width===390){
    const pending=page.waitForEvent('download');await click('PDF 파일 받기');
    const pdf=info.outputPath('record.pdf');await (await pending).saveAs(pdf);await checkPrintSource(page,pdf);
  }
});

for(const width of [390,768,1440])test(width+'px 주간 합계가 같아도 세트가 늘어난 종목과 회차를 확인한다',async({page},info)=>{
  await page.setViewportSize({width,height:930});page.setDefaultTimeout(5000);
  await member(page,'new');
  const click=(name:string)=>page.getByRole('button',{name,exact:true}).click();
  const f=(name:string)=>page.getByLabel(name,{exact:true});
  const compact=await page.getByRole('navigation',{name:'정보 입력 이동'}).isVisible();
  if(compact)await panel(page,'setup','회원 정보');
  await f('주당 가능 횟수').fill('3');
  await f('우선 목표 / 케이스').selectOption('hypertrophy');
  await page.getByText('운동 가능 요일 · 미지정',{exact:true}).click();
  for(const day of ['수','목','금'])await click(day+'요일 가능');
  await page.locator('.resistance-settings summary').click();
  for(const name of ['확인한 저항운동만 사용','맨몸 스쿼트','힙 브리지','벽 밀기','버드독'])
    await page.getByRole('checkbox',{name,exact:true}).check();
  await f('확인 상태 · 기본 정보·환경').selectOption('confirmed');
  if(compact)await panel(page,'setup','계획 준비');
  await click('운동계획 초안 만들기');
  if(compact)await panel(page,'work','검토·확정');
  await click('전체 계획 검토');
  const finding=page.locator('.review-findings li').filter({hasText:'종목별 세트 분배 확인'});
  for(const text of ['전체 12세트 유지','벽 밀기 2 → 4세트','버드독 2 → 4세트'])await expect(finding).toContainText(text);
  await finding.screenshot({path:info.outputPath('distribution.png')});
  await noOverflow(page);await finding.getByRole('button',{name:'해당 세션 보기'}).click();
  await expect(f('세션 날짜')).toHaveValue('2027-01-06');
  if(compact)await panel(page,'work','검토·확정');
  await f('계획 확인자').fill('합성 확인자');await page.getByRole('checkbox',{name:/실행량·제한·부하/}).check();
  await click('회원용 계획 확정');
  await expect(page.locator('.member-output')).toContainText('버드독');await noOverflow(page);
});

for(const width of [390,768,1440])test(width+'px 수행 반응 비교 · 통증 보류와 재확인, 반복 조절 후 확정본 대조',async({page},info)=>{
  await page.setViewportSize({width,height:940});page.setDefaultTimeout(6500);
  await member(page,'new');
  const click=(name:string)=>page.getByRole('button',{name,exact:true}).click();
  const f=(name:string)=>page.getByLabel(name,{exact:true});
  const compact=await page.getByRole('navigation',{name:'정보 입력 이동'}).isVisible();
  const move=async(name:string)=>{if(compact)await panel(page,'setup',name);};
  await f('계획 기간 (주)').fill('1');
  await move('회원 정보');
  await recordChair(page);
  await click('시작량 선택 해제');
  await f('실제 세트').fill('2');
  await page.getByText('최근 7일 운동·희망 일정 (선택)',{exact:true}).click();
  await f('이 중 근력운동을 한 날 (일)').fill('2');
  await f('최근 7일 운동 횟수').fill('2');await f('최근 7일의 마지막 날').fill('2026-12-11');
  await click('수행 반응으로 시작량 비교');
  for(const [label,value] of Object.entries({'실제 노력도 (0~10)':'5','목표 노력도 (0~10)':'7','실제 반복 여유 (회)':'4','목표 반복 여유 (회)':'2','회복 확인일':'2026-12-11'}))
    await f(label).fill(value);
  await f('수행 후 피로').selectOption('usual');
  await f('운동 전과 비교한 통증').selectOption('new');
  await f('다음 운동 전 회복').selectOption('ready');
  await f('목표 분량과 자세를 끝까지 유지함').check();
  await f('다음에도 같은 부하·장비·방법으로 수행').check();
  const result=page.locator('.response-result');
  const confirmFacts=async()=>{
    await click('기본 정보·환경 확인으로 이동');
    await expect(f('확인 상태 · 기본 정보·환경')).toBeFocused();
    await f('확인 상태 · 기본 정보·환경').selectOption('confirmed');
    await click('의자 앉았다 일어나기 반응 비교로 이동');
  };
  await confirmFacts();
  await expect(result).toContainText('해당 동작 보류');
  await move('계획 준비');await click('운동계획 초안 만들기');
  await expect(page.getByRole('alert')).toContainText('통증이 새로');
  await expect(page.locator('.response-entry')).toBeVisible();
  await f('우선 목표 / 케이스').selectOption('rehab');
  await click('의자 앉았다 일어나기 반응 비교로 이동');
  await expect(result).toBeFocused();await expect(result).toContainText('해당 동작 보류');
  await expect(f('운동 전과 비교한 통증')).toHaveValue('new');
  await f('우선 목표 / 케이스').selectOption('strength');
  await click('의자 앉았다 일어나기 반응 비교로 이동');
  await f('운동 전과 비교한 통증').selectOption('none');
  await confirmFacts();await expect(result).toContainText('분량 유지');
  await page.getByText('직전 수행과 비교해 증량 검토 (선택)').click();
  const previous=f('직전 양호 수행일'),recovered=f('직전 수행 후 회복 확인일');
  await previous.fill('2026-12-06');
  await recovered.fill('2026-12-06');
  await expect(page.getByText(/직전 회복 확인일은 직전 수행 다음 날/)).toBeVisible();
  await recovered.fill('2026-12-07');
  await expect(f('원기록에서 같은 동작의 실제 수행 확인')).toHaveCount(0);
  await confirmFacts();
  await expect(result).toContainText('외부 기록의 날짜만으로');
  await expect(result).toContainText('16회 → 16회');
  await previous.fill('2026-12-05');
  await expect(recovered).toHaveValue('');
  await recovered.fill('2026-12-08');
  await confirmFacts();await expect(result).toContainText('분량 유지');
  await f('확인 상태 · 현재 증상·건강 확인').selectOption('confirmed');
  await f('내용 · 현재 증상·건강 확인').fill('의자 앉았다 일어나기 허가 미확인');
  await expect(result).toContainText('허가 미확인');
  await expect(result.getByRole('button',{name:'제안량을 시작량으로 선택'})).toHaveCount(0);
  await noOverflow(page);
  await result.screenshot({path:info.outputPath('pending.png')});
  await f('내용 · 현재 증상·건강 확인').fill('현재 증상 없음');
  await expect(result).toContainText('16회 → 16회');
  await noOverflow(page);
  await page.screenshot({path:info.outputPath('compare.png')});
  await result.screenshot({path:info.outputPath('proposal.png')});
  await click('제안량을 시작량으로 선택');
  await expect(f('시작 반복 (회)')).toHaveValue('8');
  await move('계획 준비');await click('운동계획 초안 만들기');await storageAction(page,'작업 저장');
  await page.reload();await storageAction(page,'저장한 운동계획');
  if(compact)await panel(page,'work','계획·대안');
  const basis=page.locator('.plan-basis');await basis.locator('summary').click();
  await expect(basis).toContainText('총 32회');
  await basis.screenshot({path:info.outputPath('week.png')});
  if(compact)await panel(page,'work','검토·확정');
  await click('전체 계획 검토');await f('계획 확인자').fill('합성 확인자');
  await page.getByRole('checkbox',{name:/실행량·제한·부하/}).check();
  await click('회원용 계획 확정');
  const out=page.locator('.member-output');
  await expect(out).toContainText('2세트 × 8회');await expect(out).toContainText('90초');
  await expect(out).not.toContainText('다람쥐');await noOverflow(page);
  await expect(out).toContainText('지난 수행과 같은 부하');
  const file=page.waitForEvent('download');await click('PDF 파일 받기');
  const path=info.outputPath('response.pdf');await (await file).saveAs(path);await checkPrintSource(page,path);
  await page.getByRole('button',{name:'계획 조건',exact:true}).click();await move('회원 정보');
  await openMemberSections(page,'training','check');
  await click('의자 앉았다 일어나기 반응 비교로 이동');
  await f('수행 후 피로').selectOption('high');
  await expect(f('확인 상태 · 기본 정보·환경')).toHaveValue('unknown');
  await click('변경한 반응과 기본 정보 재확인');
  await expect(f('확인 상태 · 기본 정보·환경')).toHaveValue('confirmed');
  await expect(result).toContainText('16회 → 14회');
  await expect(result).toContainText('12.5% 감소');
  await expect(result).toContainText('50%');
  await result.screenshot({path:info.outputPath('fatigue.png')});
  await expect(f('시작 반복 (회)')).toHaveValue('8');
  page.once('dialog',d=>d.accept());await click('제안량을 시작량으로 선택');
  await expect(f('시작 세트')).toHaveValue('2');await expect(f('시작 반복 (회)')).toHaveValue('7');
  await move('계획 준비');await click('운동계획 초안 만들기');
  if(compact)await panel(page,'work','검토·확정');
  await click('전체 계획 검토');await f('계획 확인자').fill('합성 확인자');
  await page.getByRole('checkbox',{name:/실행량·제한·부하/}).check();
  await click('회원용 계획 확정');await expect(out).toContainText('2세트 × 7회');
  if(width===390){
    const pending=page.waitForEvent('download');await click('PDF 파일 받기');
    const pdf=info.outputPath('fatigue.pdf');await (await pending).saveAs(pdf);await checkPrintSource(page,pdf);
  }
  await page.getByRole('button',{name:/확정본 1 ·/}).click();
  await expect(out).toContainText('2세트 × 8회');await noOverflow(page);
  await page.getByRole('button',{name:'계획 조건',exact:true}).click();await move('회원 정보');
  await openMemberSections(page,'training','check');
  await click('의자 앉았다 일어나기 반응 비교로 이동');
  await f('실제 반복 (회)').fill('3');
  await f('실제 노력도 (0~10)').fill('7');
  await f('실제 반복 여유 (회)').fill('2');
  await f('회복 확인일').fill('2026-12-11');
  await f('목표 분량과 자세를 끝까지 유지함').check();
  await f('다음에도 같은 부하·장비·방법으로 수행').check();
  await confirmFacts();
  await expect(result).toContainText('20% 넘게');
  await click('합의한 감량 직접 입력');
  await f('시작 세트').fill('2');await f('시작 반복 (회)').fill('2');
  await confirmFacts();await expect(result).toContainText('기존 선택을 유지');
  await f('수행일').fill('2026-12-09');
  await expect(f('운동 전과 비교한 통증')).toHaveValue('unknown');
  await expect(f('다음 운동 전 회복')).toHaveValue('unknown');
  await expect(f('수행 후 피로')).toHaveValue('high');
  await f('운동 전과 비교한 통증').selectOption('worse');
  await f('수행일').fill('2026-12-08');
  await expect(result).toContainText('해당 동작 보류');
});

for (const width of [390, 768, 1440]) for (const [goal, label, reps, rest] of [
  ['strength', '근력', '6', '120'],
  ['hypertrophy', '근비대', '10', '90'],
] as const) {
  test(`${width}px 목표별 시작량 · ${label} 초안과 확정본의 반복·휴식·강도·부하`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 940 });
    await member(page, 'new');
    const compact = await page.getByRole('navigation', { name: '정보 입력 이동' }).isVisible();
    const field = (name: string) => page.getByLabel(name, { exact: true });
    const click = (name: string) => page.getByRole('button', { name, exact: true }).click();
    const movement = '의자 앉았다 일어나기';
    if (compact) await panel(page, 'setup', '회원 정보');
    await field('우선 목표 / 케이스').selectOption(goal);
    await page.locator('.resistance-settings summary').click();
    await page.getByRole('checkbox', { name: movement, exact: true }).check();
    await page.getByText('최근 7일 운동·희망 일정 (선택)', { exact: true }).click();
    await field('이 중 근력운동을 한 날 (일)').fill('2');
    await field('최근 7일 운동 횟수').fill('2');
    await field('최근 7일의 마지막 날').fill('2026-12-11');
    await field('확인 상태 · 기본 정보·환경').selectOption('confirmed');
    if (compact) await panel(page, 'setup', '계획 준비');
    await click('운동계획 초안 만들기');
    await expect(field('세션 날짜')).toHaveValue('2026-12-30');
    const card = page.locator('.exercise-card').filter({ has: page.getByText(movement, { exact: true }) });
    if (await card.getAttribute('open') === null) await card.locator('summary').first().click();
    await openRecord(card);
    const input = (name: string) => card.getByLabel(name, { exact: true });
    await expect(input('세트')).toHaveValue('2');
    await expect(input('세트당 반복')).toHaveValue(reps);
    await expect(input('세트 사이 휴식 (초)')).toHaveValue(rest);
    await card.getByRole('button',{name:'수행 기준',exact:true}).click();
    const intensity = await input('강도·척도').inputValue();
    const load = await input('부하 또는 현장 부하 결정 방법').inputValue();
    expect(intensity).toContain(label);
    expect(load).toContain(label);
    for (const name of ['강도·척도','부하 또는 현장 부하 결정 방법'])
      expect(await input(name).evaluate(el=>el.scrollHeight<=el.clientHeight+1 && el.scrollWidth<=el.clientWidth+1)).toBe(true);
    await noOverflow(page);
    await card.screenshot({ path: info.outputPath('goal.png') });

    if (compact) await panel(page, 'work', '검토·확정');
    await click('전체 계획 검토');
    await field('계획 확인자').fill('합성 확인자');
    await page.getByRole('checkbox', { name: /실행량·제한·부하/ }).check();
    await click('회원용 계획 확정');
    const output = page.locator('.member-output .output-exercise').filter({ hasText: movement }).first();
    await expect(output).toContainText(`2세트 × ${reps}회 · 휴식: ${rest}초`);
    await expect(output).toContainText(intensity);
    await expect(output).toContainText(load);
    await noOverflow(page);
    if (width===390) {
      const [download]=await Promise.all([page.waitForEvent('download'),click('PDF 파일 받기')]);
      await download.saveAs(info.outputPath(goal+'.pdf'));
      const {PDFDocument}=await import('pdf-lib');
      const {readFile}=await import('node:fs/promises');
      const pdf=await PDFDocument.load(await readFile(info.outputPath(goal+'.pdf')));
      expect(pdf.getPageCount()).toBe(5);
      await checkPrintSource(page,info.outputPath(goal+'.pdf'));
    }
    await click('계획 상담으로 돌아가기');
    if (await card.getAttribute('open')===null) await card.locator('summary').first().click();
    await openRecord(card);
    await card.getByRole('button',{name:'운동 정보',exact:true}).click();
    await input('운동 종류').selectOption('aerobic');
    await card.getByRole('button',{name:'수행 기준',exact:true}).click();
    await expect(input('강도·척도')).toHaveValue('');
    await expect(input('부하 또는 현장 부하 결정 방법')).toHaveValue('');
  });
}

for (const width of [390,768,1440]) test(width+'px 회원 전환 · 저장본과 미저장 확정 이력·확인자를 분리한다', async ({page},info)=>{
  await page.setViewportSize({width,height:900});
  const f=(name:string)=>page.getByLabel(name,{exact:true});
  const b=(name:string)=>page.getByRole('button',{name,exact:true});
  const picker=page.getByRole('dialog');
  const output=page.locator('.member-output');
  for (const name of ['가','나']){
    await member(page,'new');
    await f('계획 시작일').fill(name==='가'?'2026-12-14':'2026-12-28');
    await b('운동계획 초안 만들기').click();
    await openSessionInfo(page);
    await f('세션 이름').fill('합성 '+name+' 회원');
    if(width<1200)await panel(page,'work','검토·확정');
    await b('전체 계획 검토').click();
    await f('계획 확인자').fill('담당 '+name);
    await page.getByRole('checkbox',{name:/실행량·제한·부하/}).check();
    await b('회원용 계획 확정').click();
    await expect(output).toContainText('합성 '+name+' 회원');
    if(name==='가')await storageAction(page,'이 브라우저에 저장');
  }
  await storageAction(page,'저장한 운동계획');
  await expect(picker).toContainText('저장하지 않은');
  await b('현재 작업 유지').click();
  await expect(output).toContainText('담당 나');
  if(width===768){
    await storageAction(page,'저장한 운동계획');
    await picker.getByRole('button',{name:/변경을 버리고 열기/}).click();
    await b('확정본 1').click();
    await expect(output).toContainText('합성 가 회원');
    await expect(page.locator('.saved-versions button[aria-pressed]')).toHaveCount(1);
    return;
  }
  await storageAction(page,'이 브라우저에 저장');
  await storageAction(page,'저장한 운동계획');
  await expect(picker.getByRole('button',{name:/시작 · 확정/})).toHaveCount(2);
  await picker.screenshot({path:info.outputPath('choices.png')});
  await picker.getByRole('button',{name:/12-14 시작/}).click();
  await expect(f('세션 이름')).toHaveValue('합성 가 회원');
  if(width<1200)await panel(page,'work','검토·확정');
  await expect(f('계획 확인자')).toHaveValue('');
  await b('확정본 1').click();
  await expect(output).toContainText('합성 가 회원');
  await expect(output).not.toContainText('담당 나');
  await expect(page.locator('.saved-versions button[aria-pressed]')).toHaveCount(1);
  await noOverflow(page);
  if(width===390){
    const [file]=await Promise.all([page.waitForEvent('download'),b('PDF 파일 받기').click()]);
    await file.saveAs(info.outputPath('restored.pdf'));
    await checkPrintSource(page,info.outputPath('restored.pdf'));
  }
  await b('새 회원 시작').click();
  await b('빈 작업 열기').click();
  await page.getByRole('button',{name:'새 운동계획 만들기'}).click();
  await expect(f('실제 나이')).toHaveValue('');
  await expect(page.locator('.flow-steps')).toHaveCount(0);
  await expect(page.locator('.header-tools').getByRole('button',{name:/확정본/})).toHaveCount(0);
});

test('다른 탭의 변경은 덮어쓰지 않는다',async({page,context})=>{
  await member(page,'new');
  await storageAction(page,'작업 저장');
  const other=await context.newPage();
  await other.goto('/?view=tools');
  await storageAction(other,'저장한 운동계획');
  await other.getByLabel('실제 나이',{exact:true}).fill('39');
  await storageAction(other,'작업 저장');
  await storageAction(page,'작업 저장');
  await expect(page.getByRole('alert')).toContainText('덮어쓰지 않았습니다');
  await page.reload();
  await storageAction(page,'저장한 운동계획');
  await expect(page.getByLabel('실제 나이',{exact:true})).toHaveValue('39');
});

test('다른 탭의 같은 판번호와 충돌하면 출력한 판과 해당 날짜를 유지한다',async({page,context})=>{
  await page.setViewportSize({width:1440,height:960});
  await member(page,'new');
  const b=(p:Page,name:string)=>p.getByRole('button',{name,exact:true});
  await b(page,'운동계획 초안 만들기').click();
  await storageAction(page,'작업 저장');
  const other=await context.newPage();
  await other.setViewportSize({width:1440,height:960});
  await other.goto('/?view=tools');
  await storageAction(other,'저장한 운동계획');
  for(const p of [page,other]){
    await b(p,'전체 계획 검토').click();
    await p.getByLabel('계획 확인자',{exact:true}).fill(p===page?'담당 가':'담당 나');
    await p.getByRole('checkbox',{name:/실행량·제한·부하/}).check();
    await b(p,'회원용 계획 확정').click();
    await expect(p.locator('.member-output')).toBeVisible();
  }
  await storageAction(other,'이 브라우저에 저장');
  await b(page,'계획 조건').click();
  await page.getByLabel('계획 시작일',{exact:true}).fill('2027-01-18');
  await b(page,'회원용 확정본').click();
  await expect(page.locator('.case-context')).toContainText('2026-12-30');
  await storageAction(page,'저장한 운동계획');
  await page.getByRole('dialog').getByRole('button',{name:/변경을 버리고 열기/}).click();
  const conflict=page.getByRole('alert').filter({hasText:'판번호'});
  await expect(conflict).toBeVisible();
  await expect(conflict).toContainText('현재 판을 유지합니다');
  const storage=page.getByRole('complementary',{name:'확정 후 작업 보관'});
  await expect(storage.getByRole('alert')).toContainText('백업·복원');
  await expect(page.locator('.case-context')).toContainText('2026-12-30');
  await expect(page.locator('.member-output')).toContainText('담당 가');
  await expect(page.locator('.member-output')).not.toContainText('담당 나');
  await expect(page.locator('.saved-versions button[aria-pressed]')).toHaveCount(1);
});

for(const width of [390,768,1440]) test(width+'px 원문 대조 후 운동 삭제·추가 시 재확인',async({page},info)=>{
  await page.setViewportSize({width,height:900});
  await member(page,'import');
  await page.getByLabel('기존 계획 원문',{exact:true}).fill('2026-12-30\n맨몸 스쿼트 2세트 8회; 휴식 60초\n힙 브리지 2세트 6회; 휴식 60초');
  await page.getByRole('button',{name:'원문 읽고 확인하기',exact:true}).click();
  const compared=page.getByRole('checkbox',{name:/원문과 일정/});
  await compared.check();
  await page.getByRole('button',{name:'이 운동 삭제',exact:true}).first().click();
  await expect(compared).not.toBeChecked();
  await expect(page.getByText(/편집한 운동 목록/)).toBeVisible();
  await page.locator('.source-review').screenshot({path:info.outputPath('source.png')});
  await compared.check();
  await openSessionInfo(page);
  await page.getByLabel('추가할 운동',{exact:true}).selectOption('custom');
  await expect(compared).not.toBeChecked();
  await noOverflow(page);
});

for(const width of [390,768,1440])test(width+'px 같은 전체 4회에서 근력운동 일수로 시작량을 구분한다',async({page},info)=>{
  await page.setViewportSize({width,height:920});
  for(const days of [0,2]){
    await member(page,'new');
    const f=(name:string)=>page.getByLabel(name,{exact:true});
    if(width<1200)await panel(page,'setup','회원 정보');
    await f('우선 목표 / 케이스').selectOption('strength');
    await page.locator('.resistance-settings summary').click();
    await page.getByRole('checkbox',{name:'의자 앉았다 일어나기',exact:true}).check();
    await page.locator('.recent-sessions summary').click();
    await f('최근 7일 운동 횟수').fill('4');
    await f('최근 7일의 마지막 날').fill('2026-12-11');
    const field=f('이 중 근력운동을 한 날 (일)');
    await field.fill('5');
    await expect(page.getByText('근력운동 일수가 전체 운동 횟수보다 많습니다.')).toBeVisible();
    await page.getByRole('group',{name:'이 중 근력운동을 한 날 (일) 빠른 선택'}).getByText(days+'일',{exact:true}).click();
    if(days===0)await page.locator('.recent-sessions').screenshot({path:info.outputPath('days.png')});
    await f('희망 횟수 (주당)').fill('2');
    await f('확인 상태 · 기본 정보·환경').selectOption('confirmed');
    if(width<1200)await panel(page,'setup','계획 준비');
    await page.getByRole('button',{name:'운동계획 초안 만들기',exact:true}).click();
    const card=page.locator('.exercise-card').filter({hasText:'의자 앉았다 일어나기'}).first();
    if(await card.getAttribute('open')===null)await card.locator('summary').first().click();
    await expect(card.getByLabel('세트',{exact:true})).toHaveValue(days===0?'1':'2');
    await expect(card.getByLabel('세트 사이 휴식 (초)',{exact:true})).toHaveValue(days===0?'60':'120');
    await noOverflow(page);
  }
});

for (const width of [390, 768, 1440]) test(width+'px 기존 계획 · 교체 운동의 실제 기록을 비교해 한 회차에만 적용', async ({page},info) => {
  await page.setViewportSize({width,height:940});
  await member(page,'import');
  const field = (name:string) => page.getByLabel(name,{exact:true});
  const click = (name:string) => page.getByRole('button',{name,exact:true}).click();
  const compact = await page.getByRole('navigation',{name:'정보 입력 이동'}).isVisible();
  const source = page.getByRole('checkbox',{name:/원문과 일정/});
  const original = '2026-12-30\n맨몸 스쿼트 2세트 5회; 휴식 60초';
  await field('계획 기간 (주)').fill('1');
  if (compact) await panel(page,'setup','회원 정보');
  await field('우선 목표 / 케이스').selectOption('strength');
  await page.getByText('확인한 동작과 시작 분량 (선택)',{exact:true}).click();
  for (const name of ['확인한 저항운동만 사용','맨몸 스쿼트','의자 앉았다 일어나기'])
    await page.getByRole('checkbox',{name,exact:true}).check();
  await click('의자 앉았다 일어나기 기록 추가');
  for(const [label,value] of Object.entries({'수행일':'2026-12-10','기록 출처':'내부 합성 확인','실제 세트':'3','실제 반복 (회)':'7','실제 휴식 (초)':'75'}))
    await field(label).fill(value);
  await field('확인 상태 · 기본 정보·환경').selectOption('confirmed');
  if (compact) await panel(page,'setup','계획 준비');
  await field('기존 계획 원문').fill(original);
  await click('원문 읽고 확인하기');
  await expect(field('운동 이름')).toHaveValue('맨몸 스쿼트');
  for (const [name,value] of Object.entries({
    '운동 목적':'하체 밀기', '강도·척도':'자각적 노력 0~10 중 3',
    '부하 또는 현장 부하 결정 방법':'체중만 사용',
    '수행 설명':'편안한 범위에서 무릎과 엉덩관절을 굽혔다 폅니다.',
    '조절·중단·재확인 조건':'불편하면 중단하고 담당자와 확인합니다.',
  })) await field(name).fill(value);
  await source.check();
  await click('운동 대안 비교');
  await field('바꿀 장비 (선택)').selectOption('의자');
  await field('바꾸려는 이유').fill('합의한 의자 동작으로 교체');
  await expect(page.locator('.alternative-card')).toHaveCount(1);
  await field('바꾸려는 이유').fill('');
  await expect(page.locator('.alternative-results')).toHaveCount(0);
  await field('바꾸려는 이유').fill('의자 동작으로 교체');
  const option = page.locator('.alternative-card');
  await expect(option).toHaveCount(1);
  await expect(option).toContainText('맨몸 스쿼트 → 의자 앉았다 일어나기');
  await expect(option).toContainText('2026-12-10 · 3세트 × 7회 · 휴식 75초');
  const toggle=option.getByRole('checkbox',{name:/이번 회차에만/});
  await expect(toggle).not.toBeChecked();
  await expect(option.locator('.impact-exercise')).toContainText('미확인');
  await toggle.check();
  await toggle.uncheck();
  await expect(option.locator('.impact-exercise')).toContainText('미확인');
  await toggle.check();
  await expect(option.locator('.impact-exercise')).toContainText('2세트 × 5회 → 3세트 × 7회');
  await expect(option.locator('.impact-exercise')).toContainText('60초 × 1회 → 75초 × 2회');
  if(width===1440){
    await click('차이와 장단점 묻기');
    await click('이 대안 선택');
    const modal=page.getByRole('dialog',{name:/적용 전 확인/});
    await expect(modal).toContainText('2026-12-30 회차');
    await expect(modal).toContainText('의자 앉았다 일어나기 (의자)');
    await expect(modal).toContainText('실제 수행 기록 반영 · 3세트 × 7회 · 휴식 75초');
    await click('돌아가기');
    await click('차이와 장단점 묻기');
  }
  await expect(option.locator('.impact-scope').filter({hasText:'계획 1주차 합계'})).toContainText('1분 30초 → 3분 33초');
  await expect(field('세트당 반복')).toHaveValue('5');
  await expect(source).toBeChecked();
  await noOverflow(page);
  await option.screenshot({path:info.outputPath('observed.png')});
  await click('적용하고 검토로 이동');
  await expect(source).not.toBeChecked();
  await expect(page.locator('.source-review pre')).toHaveText(original);
  await expect(field('운동 이름')).toHaveValue('의자 앉았다 일어나기');
  await expect(field('필요 장비')).toHaveValue('의자');
  await expect(field('세트')).toHaveValue('3');
  await expect(field('세트당 반복')).toHaveValue('7');
  await expect(field('세트 사이 휴식 (초)')).toHaveValue('75');
  if (compact) await panel(page,'work','검토·확정');
  const review = page.locator('.review-findings');
  await expect(review).toContainText('읽힌 계획 확인 대기');
  await review.getByRole('button',{name:'계획 항목 확인하기',exact:true}).click();
  await source.check();
  await expect(page.locator('#work-review')).toBeVisible();
  await expect(page.locator('.review-status')).toHaveText('현재 버전 검토 완료');
  await expect(review).not.toContainText('선택한 시작량과 다름');
  await field('계획 확인자').fill('합성 확인자');
  await page.getByRole('checkbox',{name:/실행량·제한·부하/}).check();
  await click('회원용 계획 확정');
  const output = page.locator('.member-output');
  for (const value of ['2026-12-30','의자 앉았다 일어나기','3세트 × 7회','75초']) await expect(output).toContainText(value);
  await expect(output).not.toContainText('내부 합성 확인');
  await expect(output).not.toContainText('맨몸 스쿼트');
  await expect(output).not.toContainText('2세트 × 5회');
  await noOverflow(page);
  await click('계획 상담으로 돌아가기');
  await click('기록 연결 해제 · 현재 분량 직접 검토');
  await expect(field('세트당 반복')).toHaveValue('7');
  await expect(page.getByRole('button',{name:/기록 연결 해제/})).toHaveCount(0);
});

for(const width of [390,768,1440])test(width+'px 기존 계획을 복원하고 부하만 바꿔도 원문 재대조가 필요하다',async({page})=>{
  await page.setViewportSize({width,height:930});
  await member(page,'import');
  const f=(name:string)=>page.getByLabel(name,{exact:true});
  const button=(name:string)=>page.getByRole('button',{name,exact:true});
  await f('기존 계획 원문').fill('2026-12-30\n맨몸 스쿼트 2세트 8회; 휴식 75초; 부하: 체중만; 강도: 자각적 노력 0~10 중 4');
  await button('원문 읽고 확인하기').click();
  const compared=page.getByRole('checkbox',{name:/원문과 일정/});
  await compared.check();
  await storageAction(page,'작업 저장');
  await page.reload();
  await storageAction(page,'저장한 운동계획');
  for(const [key,value] of [['부하 또는 현장 부하 결정 방법','추가 중량 없음'],['강도·척도','자각적 노력 0~10 중 5'],['필요 장비','의자']]){
    await expect(compared).toBeChecked();
    const input=f(key);
    if (await input.evaluate(e=>e.tagName)==='SELECT') await input.selectOption(value);
    else await input.fill(value);
    await expect(compared).not.toBeChecked();
    await compared.check();
  }
});

for(const width of [390,768,1440])test(width+'px 근력 일수 질문에서 해당 입력으로 이동해 직접 선택한다',async({page},info)=>{
  await page.setViewportSize({width,height:920});
  await member(page,'new');
  const f=(name:string)=>page.getByLabel(name,{exact:true});
  const compact=width<1200;
  if(compact)await panel(page,'setup','회원 정보');
  await f('우선 목표 / 케이스').selectOption('strength');
  await page.locator('.recent-sessions summary').click();
  await f('최근 7일 운동 횟수').fill('3');
  await f('최근 7일의 마지막 날').fill('2026-12-11');
  await page.locator('.recent-sessions summary').click();
  await f('확인 상태 · 기본 정보·환경').selectOption('confirmed');
  if(compact)await panel(page,'setup','계획 준비');
  const prompt=page.locator('.strength-question');
  await expect(prompt).toContainText('운동 3회 중 근력운동');
  await prompt.screenshot({path:info.outputPath('question.png')});
  await prompt.getByRole('button',{name:'기록 수정'}).click();
  await expect(f('이 중 근력운동을 한 날 (일)')).toBeFocused();
  await page.getByRole('group',{name:'이 중 근력운동을 한 날 (일) 빠른 선택'}).getByText('2일',{exact:true}).click();
  await f('확인 상태 · 기본 정보·환경').selectOption('confirmed');
  if(compact)await panel(page,'setup','계획 준비');
  await expect(prompt.getByRole('button',{name:'2일',exact:true})).toHaveAttribute('aria-pressed','true');
  await page.getByRole('button',{name:'운동계획 초안 만들기',exact:true}).click();
  await expect(f('세션 날짜')).toHaveValue('2026-12-30');
  await noOverflow(page);
  await page.getByRole('button',{name:'계획 조건'}).click();
  if(compact)await panel(page,'setup','회원 정보');
  await openMemberSections(page,'check');
  await page.locator('#setup-member .recent-sessions summary').click();
  await f('이 중 근력운동을 한 날 (일)').fill('');
  await f('확인 상태 · 기본 정보·환경').selectOption('confirmed');
  await page.getByRole('button',{name:'계획 상담'}).click();
  if(compact)await panel(page,'work','검토·확정');
  await page.getByRole('button',{name:'전체 계획 검토',exact:true}).click();
  await page.locator('.review-findings').getByRole('button',{name:'근력운동 일수 입력'}).click();
  await expect(page.locator('#work-member').getByLabel('이 중 근력운동을 한 날 (일)',{exact:true})).toBeFocused();
});

async function recentStrength(page:Page,width:number,total=4) {
  await page.setViewportSize({width,height:920});
  await member(page,'new');
  if(width<1200)await panel(page,'setup','회원 정보');
  const f=(name:string)=>page.getByLabel(name,{exact:true});
  await f('우선 목표 / 케이스').selectOption('strength');
  await page.locator('.recent-sessions summary').click();
  await f('최근 7일 운동 횟수').fill(String(total));
  await f('최근 7일의 마지막 날').fill('2026-12-11');
  await f('확인 상태 · 기본 정보·환경').selectOption('confirmed');
  if(width<1200)await panel(page,'setup','계획 준비');
}

for(const width of [390,768,1440])test(width+'px 근력 일수 미응답 · 미시연 동작의 시작량을 직접 조정하고 검토한다',async({page},info)=>{
  await recentStrength(page,width);
  const b=(name:string)=>page.getByRole('button',{name,exact:true});
  await b('운동계획 초안 만들기').click();
  const card=page.locator('.exercise-card').filter({hasText:/의자 앉았다 일어나기|맨몸 스쿼트/}).first();
  if(await card.getAttribute('open')===null)await card.locator('summary').first().click();
  await openRecord(card);
  const field=card.getByLabel('세트',{exact:true});
  await expect(field).toHaveValue('1');
  await field.fill('2');
  if(width<1200)await panel(page,'work','검토·확정');
  await b('전체 계획 검토').click();
  const note=page.locator('.review-findings').getByText(/수행을 확인하지 않은 운동이 2세트/).first();
  await expect(note).toBeVisible();
  await expect(note).toHaveText(/의자 앉았다 일어나기|맨몸 스쿼트/);
  await note.screenshot({path:info.outputPath('sets.png')});
  await page.getByLabel('계획 확인자',{exact:true}).fill('합성 검토자');
  await page.getByRole('checkbox',{name:/실행량·제한·부하/}).check();
  await b('회원용 계획 확정').click();
  await expect(page.locator('.member-output')).toContainText('합성 검토자');
  await noOverflow(page);
});

for(const width of [390,768,1440])test(width+'px 계획 준비에서 근력 일수와 시작 희망을 확인하고 이전 평가를 무효화한다',async({page},info)=>{
  await recentStrength(page,width);
  const q=page.getByRole('region',{name:'근력운동 일정 확인'});
  const pick=(name:string)=>q.getByRole('button',{name,exact:true});
  const b=(name:string)=>page.getByRole('button',{name,exact:true});
  await expect(q).toContainText('합성 확인 기록');
  await expect(q).toContainText('2026-12-05');
  await expect(pick('5일')).toHaveCount(0);
  await expect(pick('미확인')).toHaveAttribute('aria-pressed','true');
  await pick('0일').click();
  await expect(pick('3회')).toHaveCount(0);
  await expect(q.locator('button[aria-pressed=true]')).toHaveCount(1);
  await pick('2회').click();
  await expect(pick('2회')).toHaveAttribute('aria-pressed','true');
  await noOverflow(page);
  await expect(q).toContainText('주 2회로 시작');
  await q.screenshot({path:info.outputPath('restart.png')});
  await b('운동계획 초안 만들기').click();
  const card=page.locator('.exercise-card').filter({hasText:/의자 앉았다 일어나기|맨몸 스쿼트/}).first();
  if(await card.getAttribute('open')===null)await card.locator('summary').first().click();
  await expect(card.getByLabel('세트',{exact:true})).toHaveValue('1');
  if(width<1200)await panel(page,'work','검토·확정');
  await b('전체 계획 검토').click();
  await page.getByLabel('계획 확인자',{exact:true}).fill('합성 검토자');
  await page.getByRole('checkbox',{name:/실행량·제한·부하/}).check();
  await expect(b('회원용 계획 확정')).toBeEnabled();
  await b('계획 조건').click();
  if(width<1200)await panel(page,'setup','계획 준비');
  await pick('2일').click();
  await expect(pick('2회')).toHaveAttribute('aria-pressed','true');
  await pick('희망 해제').click();
  await pick('미확인').click();
  await expect(pick('미확인')).toHaveAttribute('aria-pressed','true');
  await pick('2일').click();
  await q.screenshot({path:info.outputPath('verified.png')});
  await b('계획 상담').click();
  if(width<1200)await panel(page,'work','검토·확정');
  await expect(b('회원용 계획 확정')).toBeHidden();
  await b('계획 조건').click();
  if(width<1200)await panel(page,'setup','계획 준비');
  await b('운동계획 초안 만들기').click();
  if(await card.getAttribute('open')===null)await card.locator('summary').first().click();
  await expect(card.getByLabel('세트',{exact:true})).toHaveValue('2');
  if(width<1200)await panel(page,'work','검토·확정');
  await b('전체 계획 검토').click();
  await page.getByRole('checkbox',{name:/실행량·제한·부하/}).check();
  await b('회원용 계획 확정').click();
  await expect(page.locator('.member-output')).toContainText('합성 검토자');
  await noOverflow(page);
});

test('계획 준비 · 확인 출처와 최근 기록이 유효한 경우에만 바로 선택하고 상충한 수행일은 다시 대조한다',async({page})=>{
  await page.setViewportSize({width:1440,height:920});
  await member(page,'new');
  const q=page.getByRole('region',{name:'근력운동 일정 확인'});
  const f=(name:string)=>page.getByLabel(name,{exact:true});
  await recordChair(page);
  await page.locator('.recent-sessions summary').click();
  await f('최근 7일 운동 횟수').fill('9');
  await f('최근 7일의 마지막 날').fill('2026-12-11');
  await expect(q).toHaveCount(0);
  await f('확인 상태 · 기본 정보·환경').selectOption('confirmed');
  await expect(q.getByRole('button',{name:'7일'})).toBeVisible();
  await expect(q.getByRole('button',{name:'8일'})).toHaveCount(0);
  await q.getByRole('button',{name:'0일'}).click();
  await expect(q).toContainText('수행일 1일이 맞지 않습니다');
  await q.getByRole('button',{name:'1일'}).click();
  await expect(q).not.toContainText('맞지 않습니다');
  await expect(f('이 중 근력운동을 한 날 (일)')).toHaveValue('1');
  await f('확인 상태 · 기본 정보·환경').selectOption('conflict');
  await expect(q).toHaveCount(0);
});

test('기록 수정 직후 다른 입력을 먼저 선택하면 예약된 이동이 포커스를 빼앗지 않는다', async ({ page }) => {
  await recentStrength(page, 390);
  const question = page.getByRole('region', { name: '근력운동 일정 확인' });
  await question.getByRole('button', { name: '2일', exact: true }).click();
  const total = page.getByLabel('최근 7일 운동 횟수', { exact: true });
  const edit = question.getByRole('button', { name: '기록 수정' });
  // Select the neighbouring field in the same frame, before the panel's deferred focus.
  await edit.evaluate(async (button, input) => {
    (button as HTMLButtonElement).click();
    await Promise.resolve();
    input.focus();
    await new Promise(requestAnimationFrame);
  }, await total.elementHandle());
  await expect(total).toBeFocused({ timeout: 1000 });
  await expect(page.getByLabel('이 중 근력운동을 한 날 (일)', { exact: true })).toHaveValue('2');
});

test('전체 운동을 0회로 정정하면 남은 근력 일수를 확인한 뒤 주당 희망을 유지한다',async({page})=>{
  await recentStrength(page,390);
  const q=page.getByRole('region',{name:'근력운동 일정 확인'});
  const pick=(name:string)=>q.getByRole('button',{name,exact:true});
  await pick('2일').click();
  await pick('기록 수정').click();
  const f=(name:string)=>page.getByLabel(name,{exact:true});
  await expect(f('이 중 근력운동을 한 날 (일)')).toBeFocused();
  await f('최근 7일 운동 횟수').fill('0');
  await expect(f('최근 7일 운동 횟수')).toHaveValue('0');
  await expect(f('이 중 근력운동을 한 날 (일)')).toHaveValue('2');
  await f('확인 상태 · 기본 정보·환경').selectOption('confirmed');
  await panel(page,'setup','계획 준비');
  await pick('2회').click();
  await expect(q).toContainText('최근 운동 0회와 근력운동 2일이 맞지 않습니다.');
  await expect(q).toContainText('합성 확인 기록');
  await expect(q).not.toContainText('주 2회로 시작');
  await pick('이전 근력운동 일수 지우기').click();
  await expect(q).toContainText('주 2회로 시작');
  await expect(pick('2회')).toHaveAttribute('aria-pressed','true');
  await page.getByRole('button',{name:'운동계획 초안 만들기',exact:true}).click();
  await expect(f('세션 날짜')).toHaveValue('2026-12-30');
});

for(const width of [390,768,1440])test(width+'px 체스트 프레스 관찰과 벽 밀기 시연 · 기록에 맞는 종목 선택 후 확정',async({page},info)=>{
  await page.setViewportSize({width,height:920});
  await member(page,'new');
  const f=(name:string)=>page.getByLabel(name,{exact:true});
  const b=(name:string)=>page.getByRole('button',{name,exact:true});
  if(width<1200)await panel(page,'setup','회원 정보');
  await f('우선 목표 / 케이스').selectOption('strength');
  await page.getByRole('checkbox',{name:'체스트 프레스 머신',exact:true}).check();
  await page.locator('.resistance-settings summary').click();
  for(const name of ['벽 밀기','머신 체스트 프레스'])
    await page.getByRole('checkbox',{name,exact:true}).check();
  await b('머신 체스트 프레스 기록 추가').click();
  for(const [label,value] of Object.entries({'수행일':'2026-12-11','기록 출처':'합성 관찰','실제 세트':'1','실제 반복 (회)':'4','실제 휴식 (초)':'119'}))await f(label).fill(value);
  await f('확인 상태 · 기본 정보·환경').selectOption('confirmed');
  if(width<1200)await panel(page,'setup','계획 준비');
  await b('운동계획 초안 만들기').click();
  const basis=page.locator('.plan-basis');
  await basis.locator('summary').click();
  await expect(basis).toContainText('머신 체스트 프레스 · 시작량 미선택');
  await expect(basis).toContainText('1세트 × 4회 · 휴식 119초');
  await basis.screenshot({path:info.outputPath('observed.png')});
  if(width<1200)await panel(page,'work','검토·확정');
  await b('전체 계획 검토').click();
  await f('계획 확인자').fill('합성 검토자');
  await page.getByRole('checkbox',{name:/실행량·제한·부하/}).check();
  await expect(b('회원용 계획 확정')).toBeDisabled();
  await page.getByRole('checkbox',{name:/여러 주의 분량/}).check();
  await b('회원용 계획 확정').click();
  await expect(page.locator('.member-output')).toContainText('머신 체스트 프레스');
  await expect(page.locator('.member-output')).not.toContainText('벽 밀기');
  await noOverflow(page);
});

for(const width of [390,768,1440])test(width+'px 운동 경험 연결 · 검색과 선택 변경, 저장 복원과 직접 편집 뒤 확정',async({page},info)=>{
  await page.setViewportSize({width,height:920});
  await member(page,'new');
  const compact=width<1200;
  const f=(name:string)=>page.getByLabel(name,{exact:true});
  const b=(name:string)=>page.getByRole('button',{name,exact:true});
  const check=(name:string)=>page.getByRole('checkbox',{name,exact:true});
  const exp=f('운동 경험·수행 가능한 동작');
  const state=f('확인 상태 · 기본 정보·환경');
  const search=f('저항운동 찾기');
  if(compact)await panel(page,'setup','회원 정보');
  await f('우선 목표 / 케이스').selectOption('strength');
  await check('체스트 프레스 머신').check();
  await exp.fill('');
  await b('확인한 동작으로 입력').click();
  await expect(search).toBeFocused();
  await search.fill('머신 상체 밀기');
  await check('머신 체스트 프레스').check();
  await search.fill('하체 밀기 의자');
  await check('의자 앉았다 일어나기').check();
  await b('선택만 · 2').click();
  await expect(page.locator('.movement-list input')).toHaveCount(2);
  await expect(exp).toHaveValue('');
  await expect(page.locator('.experience-link')).toContainText('머신 체스트 프레스, 의자 앉았다 일어나기');
  await page.locator('.movement-search').evaluate(el=>el.scrollIntoView({block:'center'}));
  await page.screenshot({path:info.outputPath('link.png')});
  await b('운동 경험에 연결').click();
  await expect(exp).toHaveValue('수행 확인 · 머신 체스트 프레스, 의자 앉았다 일어나기');
  await expect(state).toHaveValue('unknown');
  await state.selectOption('confirmed');
  await search.fill('체스트 프레스 머신');
  await expect(check('머신 체스트 프레스')).toBeChecked();
  await expect(check('의자 앉았다 일어나기')).toHaveCount(0);
  await b('연결한 동작 보기').click();
  await expect(b('선택만 · 2')).toBeFocused();
  await expect(check('의자 앉았다 일어나기')).toBeChecked();
  await expect(search).toHaveValue('');
  await expect(state).toHaveValue('confirmed');
  await noOverflow(page);
  await storageAction(page,'작업 저장');
  await page.reload();
  await storageAction(page,'저장한 운동계획');
  if(compact)await panel(page,'setup','회원 정보');
  await openMemberSections(page,'training','check');
  await b('연결한 동작 보기').click();
  // Removing a selection also removes that checkbox from the filtered list.
  await expect(check('의자 앉았다 일어나기')).toBeChecked();
  await check('의자 앉았다 일어나기').click();
  await expect(check('의자 앉았다 일어나기')).toHaveCount(0);
  await expect(exp).toHaveValue('수행 확인 · 머신 체스트 프레스');
  await expect(state).toHaveValue('unknown');
  await check('머신 체스트 프레스').uncheck();
  await expect(exp).toHaveValue('');
  await check('의자 앉았다 일어나기').check();
  await b('운동 경험에 연결').click();
  await exp.fill('합성 대면 확인 · 의자 동작 연습');
  await check('머신 체스트 프레스').check();
  await expect(exp).toHaveValue('합성 대면 확인 · 의자 동작 연습');
  await expect(b('운동 경험에 연결')).toHaveCount(0);
  await state.selectOption('confirmed');
  if(compact)await panel(page,'setup','계획 준비');
  await b('운동계획 초안 만들기').click();
  if(compact)await panel(page,'work','검토·확정');
  await b('전체 계획 검토').click();
  await f('계획 확인자').fill('합성 검토자');
  await page.getByRole('checkbox',{name:/실행량·제한·부하/}).check();
  await b('회원용 계획 확정').click();
  await expect(page.locator('.member-output')).toContainText('머신 체스트 프레스');
  await noOverflow(page);
});

test('운동 경험 연결 후 재입력 없이 생성·확정하고 선택을 바꾸면 재확인한다',async({page})=>{
  await page.setViewportSize({width:390,height:900});
  await member(page,'new');
  const f=(name:string)=>page.getByLabel(name,{exact:true});
  const b=(name:string)=>page.getByRole('button',{name,exact:true});
  const chair=page.getByRole('checkbox',{name:'의자 앉았다 일어나기',exact:true});
  await panel(page,'setup','회원 정보');
  await f('운동 경험·수행 가능한 동작').fill('');
  await b('확인한 동작으로 입력').click();
  await chair.check();
  await b('운동 경험에 연결').click();
  await f('확인 상태 · 기본 정보·환경').selectOption('confirmed');
  await panel(page,'setup','계획 준비');
  await b('운동계획 초안 만들기').click();
  await panel(page,'work','검토·확정');
  await b('전체 계획 검토').click();
  await f('계획 확인자').fill('합성 담당자');
  await page.getByRole('checkbox',{name:/실행량·제한·부하/}).check();
  await b('회원용 계획 확정').click();
  await expect(page.locator('.member-output')).toContainText('의자 앉았다 일어나기');
  await b('계획 조건').click();
  await panel(page,'setup','회원 정보');
  await openMemberSections(page,'training');
  await b('연결한 동작 보기').click();
  await chair.uncheck();
  await expect(f('운동 경험·수행 가능한 동작')).toHaveValue('');
  await b('계획 상담').click();
  await panel(page,'work','검토·확정');
  await b('전체 계획 검토').click();
  await expect(b('회원용 계획 확정')).toBeHidden();
  await b('확정본 1').click();
  await expect(page.locator('.member-output')).toContainText('의자 앉았다 일어나기');
});

for(const width of [390,768,1440])test(width+'px 확정 전 대조 · 회차 이동, 건강 기록 수정과 재검토, 내부 정보 분리',async({page},info)=>{
  await page.setViewportSize({width,height:900});page.setDefaultTimeout(5000);await member(page,'new');
  const click=(name:string)=>page.getByRole('button',{name,exact:true}).click();
  const f=(name:string)=>page.getByLabel(name,{exact:true});
  const compact=await page.getByRole('navigation',{name:'정보 입력 이동'}).isVisible();
  if(compact)await panel(page,'setup','회원 정보');
  const state=f('확인 상태 · 현재 증상·건강 확인'), note=f('내용 · 현재 증상·건강 확인');
  await note.fill('내부 대조 기록 하나');await state.selectOption('confirmed');
  if(compact)await panel(page,'setup','계획 준비');
  await click('운동계획 초안 만들기');
  if(compact)await panel(page,'work','검토·확정');
  await click('전체 계획 검토');
  const context=page.getByRole('region',{name:'확정 전 회원 기록 대조'});
  await expect(context).toContainText('내부 대조 기록 하나');
  await expect(context).toContainText('상한 35분');
  const wishes=context.getByText('회원 요청과 제외 기간 대조');
  await wishes.click();await expect(context.getByText('현재 계획 · 1주 2회 / 2주 2회')).toBeVisible();
  await wishes.click();
  await context.getByText('회차별 운동 확인·수정').click();
  const last=context.getByRole('button',{name:/4회차/});
  const date=await last.locator('b').innerText();
  await context.evaluate(e=>e.scrollIntoView({block:'center'}));await context.screenshot({path:info.outputPath('compare.png')});await noOverflow(page);
  await last.click();await expect(f('세션 날짜')).toHaveValue(date.split(' · ')[1]);
  if(compact)await panel(page,'work','검토·확정');
  const ack=page.getByRole('checkbox',{name:/실행량·제한·부하/});
  await ack.check();await click('건강 기록 수정');await expect(state).toBeFocused();
  await note.fill('내부 대조 기록 둘');await state.selectOption('confirmed');
  if(compact)await panel(page,'work','검토·확정');
  await expect(context).toHaveCount(0);await expect(ack).toHaveCount(0);
  await click('전체 계획 검토');await expect(context).toContainText('내부 대조 기록 둘');
  await expect(ack).not.toBeChecked();
  await f('계획 확인자').fill('합성 확인자');await ack.check();
  await f('계획 확인자').fill('합성 인계자');await expect(ack).not.toBeChecked();
  await expect(page.getByRole('button',{name:'회원용 계획 확정',exact:true})).toBeDisabled();
  await ack.check();await click('회원용 계획 확정');
  await expect(page.locator('.member-output')).toBeVisible();
  await expect(page.locator('.member-output')).not.toContainText('내부 대조 기록');await noOverflow(page);
});

for(const width of [390,820,1320])test(width+'px 개인 우선순위 · 두 기준 적용과 저장 복원, 선택 해제',async({page},info)=>{
  await page.setViewportSize({width,height:940});page.setDefaultTimeout(5000);await member(page,'new');
  const f=(name:string)=>page.getByLabel(name,{exact:true});
  const click=(name:string)=>page.getByRole('button',{name,exact:true}).click();
  const compact=await page.getByRole('navigation',{name:'정보 입력 이동'}).isVisible();
  if(compact)await panel(page,'setup','회원 정보');
  await f('회당 가능 시간 (분)').fill('30');
  const open=()=>page.getByText('확인한 동작과 시작 분량 (선택)',{exact:true}).click();
  await open();
  const lift=page.getByRole('checkbox',{name:'버드독',exact:true});
  await lift.check();
  const lead=f('먼저 할 저항운동 (선택)'), mixed=f('혼합 회차 우선순위 (선택)');
  await lead.selectOption('bird-dog');
  const cardio=f('현재 수행을 확인한 유산소 운동 (선택)');
  await cardio.selectOption('walk');await mixed.selectOption('aerobic');
  await f('확인 상태 · 기본 정보·환경').selectOption('confirmed');
  if(compact)await panel(page,'setup','계획 준비');
  await click('운동계획 초안 만들기');
  const basis=page.locator('details[aria-label="회차 구성과 입력 대조"]');
  await basis.locator('summary').click();
  await expect(basis).toContainText('버드독 먼저 / 현재 1번째');
  await expect(basis).toContainText('유산소 우선 / 현재 유산소 먼저');
  await basis.evaluate(e=>e.scrollIntoView({block:'center'}));await basis.screenshot({path:info.outputPath('priority.png')});
  await noOverflow(page);await storageAction(page,'작업 저장');await page.reload();await storageAction(page,'저장한 운동계획');
  if(compact)await panel(page,'work','계획·대안');
  await basis.locator('summary').click();await expect(basis).toContainText('버드독 먼저 / 현재 1번째');
  await click('계획 조건');if(compact)await panel(page,'setup','회원 정보');
  await openMemberSections(page,'training');
  await open();await expect(mixed).toHaveValue('aerobic');await expect(lead).toHaveValue('bird-dog');
  await lift.uncheck();await lift.check();await expect(lead).toHaveValue('');
  await cardio.selectOption('cycle');await expect(mixed).toHaveValue('');
});

for(const width of [390,768,1440])test(width+'px 최근 한 회차에서 주 3회로 변경한 뒤 주간 상한에 맞춰 직접 합의한다',async({page},info)=>{
  await page.setViewportSize({width,height:940});
  await member(page,'new');
  const click=(name:string)=>page.getByRole('button',{name,exact:true}).click();
  const f=(name:string)=>page.getByLabel(name,{exact:true});
  const compact=await page.getByRole('navigation',{name:'정보 입력 이동'}).isVisible();
  await f('계획 기간 (주)').fill('1');
  if(compact)await panel(page,'setup','회원 정보');
  await f('주당 가능 횟수').fill('3');
  await recordChair(page);
  await click('시작량 선택 해제');
  await f('실제 세트').fill('2');
  await page.getByText('최근 7일 운동·희망 일정 (선택)',{exact:true}).click();
  await f('최근 7일 운동 횟수').fill('1');
  await f('이 중 근력운동을 한 날 (일)').fill('1');
  await f('최근 7일의 마지막 날').fill('2026-12-11');
  await f('희망 횟수 (주당)').fill('3');
  await click('수행 반응으로 시작량 비교');
  await f('실제 반복 여유 (회)').fill('3');
  await f('목표 반복 여유 (회)').fill('3');
  await f('회복 확인일').fill('2026-12-11');
  await f('수행 후 피로').selectOption('usual');
  await f('운동 전과 비교한 통증').selectOption('none');
  await f('다음 운동 전 회복').selectOption('ready');
  await f('목표 분량과 자세를 끝까지 유지함').check();
  await f('다음에도 같은 부하·장비·방법으로 수행').check();
  await f('확인 상태 · 기본 정보·환경').selectOption('confirmed');
  const result=page.locator('.response-result');
  await expect(result).toContainText('최대 5회');
  await noOverflow(page);
  await result.screenshot({path:info.outputPath('frequency.png')});
  await click('합의한 감량 직접 입력');
  await f('시작 세트').fill('1');
  await f('시작 반복 (회)').fill('5');
  await f('확인 상태 · 기본 정보·환경').selectOption('confirmed');
  await expect(result).toContainText('기존 선택을 유지');
  if(compact)await panel(page,'setup','계획 준비');
  await click('운동계획 초안 만들기');
  if(compact)await panel(page,'work','검토·확정');
  await click('전체 계획 검토');
  await f('계획 확인자').fill('합성 확인자');
  await page.getByRole('checkbox',{name:/실행량·제한·부하/}).check();
  await click('회원용 계획 확정');
  await expect(page.locator('.member-output')).toContainText('1세트 × 5회');
  await noOverflow(page);
});

for (const width of [390,820,1440]) test(width+'px 확정본 수행 대조 · 허용 철회와 재확인, 이전 판 보존',async({page},info)=>{
  await page.setViewportSize({width,height:1000});
  page.setDefaultTimeout(6000);
  const f=(name:string)=>page.getByLabel(name,{exact:true});
  const click=(name:string)=>page.getByRole('button',{name,exact:true}).click();
  const compact=()=>page.getByRole('navigation',{name:'정보 입력 이동'}).isVisible();
  const move=async(name:string)=>{if(await compact())await panel(page,'setup',name);};
  const out=page.locator('.member-output');
  async function finish(reps:number) {
    await move('계획 준비');
    await click('운동계획 초안 만들기');
    if(await page.getByRole('navigation',{name:'작업 패널 이동'}).isVisible()) await panel(page,'work','검토·확정');
    await click('전체 계획 검토');
    await f('계획 확인자').fill('합성 확인자');
    await page.getByRole('checkbox',{name:/실행량·제한·부하/}).check();
    await click('회원용 계획 확정');
    await expect(out).toContainText('2세트 × '+reps+'회');
    await expect(out).not.toContainText(/다람쥐|이전 수행 대조|직전 양호일/);
  }
  async function observe(date:string,checked:string) {
    await f('수행일').fill(date);
    await f('최근 7일의 마지막 날').fill(checked);
    await f('실제 노력도 (0~10)').fill('5');
    await f('목표 노력도 (0~10)').fill('7');
    await f('회복 확인일').fill(checked);
    await f('수행 후 피로').selectOption('usual');
    await f('운동 전과 비교한 통증').selectOption('none');
    await f('다음 운동 전 회복').selectOption('ready');
    await f('목표 분량과 자세를 끝까지 유지함').check();
    await f('다음에도 같은 부하·장비·방법으로 수행').check();
    await f('확인 상태 · 기본 정보·환경').selectOption('confirmed');
    await expect(page.locator('.response-result')).toContainText('분량 유지');
  }
  await member(page,'new');
  await f('계획 시작일').fill('2026-12-14');
  await f('계획 기간 (주)').fill('1');
  await move('회원 정보');
  await recordChair(page);
  await click('시작량 선택 해제');
  await f('실제 세트').fill('2');
  const recent=page.getByText('최근 7일 운동·희망 일정 (선택)',{exact:true});
  await recent.click();
  await f('최근 7일 운동 횟수').fill('2');
  await f('이 중 근력운동을 한 날 (일)').fill('2');
  await click('수행 반응으로 시작량 비교');
  await observe('2026-12-05','2026-12-06');
  await click('제안량을 시작량으로 선택');
  await finish(8);
  const original=await out.innerText();
  await click('계획 조건');
  await move('계획 준비');
  await f('계획 시작일').fill('2026-12-21');
  await move('회원 정보');
  await openMemberSections(page,'training','check');
  await click('의자 앉았다 일어나기 반응 비교로 이동');
  if(!await f('최근 7일의 마지막 날').isVisible()) await recent.click();
  await observe('2026-12-10','2026-12-11');
  const summary=page.getByText('직전 수행과 비교해 증량 검토 (선택)',{exact:true});
  await summary.click();
  const grant=f('같은 회원이며 기록을 비교할 권한이 있습니다');
  const history=page.locator('.response-history');
  await expect(history).not.toContainText('2026-12-05');
  await grant.check();
  await expect(history).toContainText('확정본 1 · 2026-12-05');
  await grant.uncheck();
  await expect(history).not.toContainText('2026-12-05');
  await grant.check();
  await f('실제 노력도 (0~10)').fill('6');
  await click('변경한 반응과 기본 정보 재확인');
  await expect(grant).not.toBeChecked();
  await grant.check();
  await expect(f('직전 양호 수행일')).toHaveValue('');
  await expect(f('시작 반복 (회)')).toHaveCount(0);
  await noOverflow(page);
  await history.screenshot({path:info.outputPath('history.png')});
  if(width===820) {
    await page.setViewportSize({width:1180,height:820});
    await noOverflow(page);
    await page.setViewportSize({width,height:1000});
  }
  const select=page.getByRole('button',{name:'조건 확인 후 2026-12-05 입력'});
  const dialogs:string[]=[];
  const dismissUnexpected=async (dialog:import('@playwright/test').Dialog)=>{ dialogs.push(dialog.message()); await dialog.dismiss(); };
  page.on('dialog',dismissUnexpected);
  const touch=await page.evaluate(()=>navigator.maxTouchPoints>0);
  if(touch) await select.tap();
  else await select.dblclick();
  expect(dialogs).toEqual([]);
  await expect(f('직전 양호 수행일')).toHaveValue('2026-12-05');
  await expect(f('직전 수행 후 회복 확인일')).toHaveValue('2026-12-06');
  await expect(page.getByText('확정본과 대조한 수행 · 2026-12-05')).toBeVisible();
  await expect(f('확인 상태 · 기본 정보·환경')).toHaveValue('unknown');
  await click('변경한 반응과 기본 정보 재확인');
  await expect(page.locator('.response-result')).toContainText('16회 → 18회');
  if (width===820) {
    await f('최근 7일 운동 횟수').fill('3');
    await f('확인 상태 · 기본 정보·환경').selectOption('confirmed');
    await expect(page.locator('.response-result')).toContainText('16회 → 16회');
    await expect(page.getByText(/이 날짜는 운동일 수를 확인할 때 사용/)).toBeVisible();
    await click('대조 해제하고 날짜 유지');
    await expect(f('직전 양호 수행일')).toHaveValue('2026-12-05');
    await expect(page.getByText(/참고용 날짜는 최근 운동일 수/)).toBeVisible();
    await click('변경한 반응과 기본 정보 재확인');
    await grant.check();
    if(touch) await select.tap();
    else await select.click();
    await click('변경한 반응과 기본 정보 재확인');
    await expect(page.locator('.response-result')).toContainText('16회 → 18회');
  }
  await expect(f('시작 반복 (회)')).toHaveCount(0);
  await click('제안량을 시작량으로 선택');
  await finish(9);
  await storageAction(page,'이 브라우저에 저장');
  await click('시작으로');
  await click('기존 계획 검토하기');
  await expect(f('기존 계획 원문')).toHaveValue('');
  await storageAction(page,'작업 저장');
  await expect(page.locator('.save-state')).toContainText('저장 이후 변경 없음');
  await page.reload();
  await storageAction(page,'저장한 운동계획');
  if(await page.getByRole('navigation',{name:'작업 패널 이동'}).isVisible()) await panel(page,'work','검토·확정');
  await click('전체 계획 검토');
  await expect(f('계획 확인자')).toBeVisible();
  await click('확정본 2');
  await expect(out).toContainText('2세트 × 9회');
  await page.getByRole('button',{name:/확정본 1 ·/}).click();
  expect(await out.innerText()).toEqual(original);
  await noOverflow(page);
  await click('계획 상담으로 돌아가기');
  page.off('dialog',dismissUnexpected);
  page.once('dialog',d=>d.accept());
  await openStorage(page);
  await click('같은 회원의 초안 복사');
  await expect(page.getByText(/새 작업으로 복사했습니다/)).toBeVisible();
  await click('계획 조건');
  await move('회원 정보');
  await openMemberSections(page,'training','check');
  await click('의자 앉았다 일어나기 반응 비교로 이동');
  await expect(page.locator('.response-result')).toContainText('16회 → 16회');
  await expect(f('직전 양호 수행일')).toHaveValue('2026-12-05');
  await expect(f('시작 반복 (회)')).toHaveValue('9');
});
