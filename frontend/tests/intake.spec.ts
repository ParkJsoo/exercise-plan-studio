import { openMemberSections } from './memberSections';
import { test, expect } from '@playwright/test';
import { seoulDate } from '../src/studio/model';

for(const width of [390,768,1440]) test(width+'px 회원 면담 · 가능 시간과 희망 일정을 구분하고 면담 출처를 재사용한다',async({page},info)=>{
  await page.setViewportSize({width,height:844});
  await page.goto('/?view=tools');
  const field=(name:string)=>page.getByLabel(name,{exact:true});
  const click=(name:string)=>page.getByRole('button',{name,exact:true}).click();
  await click('새 운동계획 만들기');
  await expect(page.getByRole('navigation',{name:'회원 입력 바로가기'})).toHaveCount(0);
  await expect(page.locator('.intake-todo')).toHaveCount(0);
  await expect(page.locator('.schedule-wish')).toHaveCount(0);
  await expect(field('운동 경험·수행 가능한 동작')).toBeHidden();
  await expect(field('확인 상태 · 운동 제한')).toBeHidden();
  await expect(field('실제 나이')).toBeInViewport();
  await expect(field('주당 가능 횟수')).toBeInViewport();
  await expect(field('회당 가능 시간 (분)')).toBeInViewport();
  await field('실제 나이').fill('38');
  await click('5회');await click('60분');
  await field('주당 가능 횟수').fill('6');
  await expect(page.getByRole('button',{name:'5회',exact:true})).toHaveAttribute('aria-pressed','false');
  await click('5회');
  await page.getByText('최근 7일 운동·희망 일정 (선택)',{exact:true}).click();
  await field('희망 횟수 (주당)').fill('2');
  await field('희망 시간 이내 (회당 분)').fill('30');
  await openMemberSections(page,'training');
  await field('운동 경험·수행 가능한 동작').fill('합성 사례 의자 동작 경험');
  await field('현재 활동·확인한 기능').fill('평일 주 2회 걷기');
  await page.getByRole('checkbox',{name:'의자',exact:true}).check();
  const names=['기본 정보·환경','현재 증상·건강 확인','운동 제한'];
  await openMemberSections(page,'check');
  await page.getByRole('button',{name:/오늘 회원 면담/}).click();
  for(const key of names) {
    await expect(field('확인 상태 · '+key)).toHaveValue('unknown');
    await expect(field('출처 · '+key)).toHaveValue('회원 면담');
    await expect(field('확인일 · '+key)).toHaveValue(seoulDate());
  }
  await expect(field('출처 · 현재 증상·건강 확인')).toBeHidden();
  await click('출처·확인일 수정');
  await expect(field('출처 · 현재 증상·건강 확인')).toBeVisible();
  await field('내용 · 기본 정보·환경').fill('합성 실내 운동 공간 확인');
  for(const key of names) await field('확인 상태 · '+key).selectOption(key===names[0]?'confirmed':'not_applicable');
  await expect(page.locator('#intake-check')).toContainText('입력 완료 3 / 3');
  await click('5회');
  await expect(field('확인 상태 · 기본 정보·환경')).toHaveValue('confirmed');
  await click('45분');
  await expect(field('확인 상태 · 기본 정보·환경')).toHaveValue('unknown');
  await click('60분');
  await click('기본 정보 재확인');
  await expect(field('확인 상태 · 기본 정보·환경')).toBeFocused();
  await field('확인 상태 · 기본 정보·환경').selectOption('confirmed');
  const summary=page.locator('.schedule-wish');
  await expect(summary).toContainText('희망 주 2회 · 회당 30분 이내');
  await expect(summary).toContainText('가능 상한 주 5회 · 회당 60분 이내');
  if(width<=1100)await click('계획 준비');
  await field('계획 기간 (주)').fill('1');
  await page.screenshot({path:info.outputPath('intake.png')});
  expect(await page.evaluate(()=>document.body.scrollWidth)).toBeLessThanOrEqual(width);
  await click('운동계획 초안 만들기');
  if(width<=1100)await click('검토·확정');
  await click('전체 계획 검토');
  await field('계획 확인자').fill('합성 담당자');
  await page.getByRole('checkbox',{name:/실행량·제한·부하/}).check();
  await click('회원용 계획 확정');
  await expect(page.locator('.member-output')).toContainText('전문가 확정');
});

test('출처 복사는 기존 기록과 상충을 보존하며 이전 제한 기록을 해제하지 않는다',async({page})=>{
  const field=(name:string)=>page.getByLabel(name,{exact:true});
  await page.goto('/?view=tools');
  await page.getByRole('button',{name:'새 운동계획 만들기'}).click();
  await openMemberSections(page,'check');
  await field('출처 · 운동 제한').fill('합성 지시');
  await field('확인 상태 · 현재 증상·건강 확인').selectOption('conflict');
  await page.getByRole('button',{name:/오늘 회원 면담/}).click();
  await expect(field('확인일 · 운동 제한')).toHaveValue('');
  await expect(field('출처 · 운동 제한')).toHaveValue('합성 지시');
  await expect(field('출처 · 현재 증상·건강 확인')).toHaveValue('');
  await expect(field('확인 상태 · 현재 증상·건강 확인')).toHaveValue('conflict');
  page.once('dialog',d=>d.dismiss());
  await field('확인 상태 · 운동 제한').selectOption('not_applicable');
  await expect(field('확인 상태 · 운동 제한')).toHaveValue('unknown');
  await expect(field('출처 · 운동 제한')).toHaveValue('합성 지시');
  await field('내용 · 운동 제한').fill('달리기 금지');
  page.once('dialog',d=>d.accept());
  await field('확인 상태 · 운동 제한').selectOption('not_applicable');
  const summary=page.locator('.member-check > summary');
  await summary.click();
  await expect(summary).toContainText('제한 기록 대조 필요');
  await expect(summary).not.toContainText('제한 없음 확인');
  await summary.click();
  await expect(field('내용 · 운동 제한')).toHaveValue('달리기 금지');
  await field('내용 · 운동 제한').fill('');
  await expect(summary).toContainText('제한 추가 확인 필요');
  await field('출처 · 운동 제한').fill('합성 재확인');
  await field('확인일 · 운동 제한').fill(seoulDate());
  await expect(summary).toContainText('제한 없음 확인');
});

test('확인 기록에서 상태를 고른 뒤에도 남은 내용·출처·확인일로 바로 이동한다',async({page})=>{
  await page.setViewportSize({width:1366,height:840});
  await page.goto('/?view=tools');
  await page.getByRole('button',{name:'새 운동계획 만들기'}).click();
  await openMemberSections(page,'check');
  const label='기본 정보·환경';
  await page.getByLabel('확인 상태 · '+label,{exact:true}).selectOption('confirmed');
  for(const [key,value] of [['내용','합성 환경 확인'],['출처','회원 진술'],['확인일',seoulDate()]]){
    await page.getByRole('button',{name:label+' '+key,exact:true}).click();
    const field=page.getByLabel(key+' · '+label,{exact:true});
    await expect(field).toBeFocused();
    await field.fill(value);
  }
  await page.getByRole('button',{name:/기본 정보와 동일/}).click();
  await expect(page.getByLabel('출처 · 운동 제한',{exact:true})).toHaveValue('회원 진술');
  await expect(page.getByLabel('확인 상태 · 운동 제한',{exact:true})).toHaveValue('unknown');
});

test('기존 계획 검토로 전환하면 원문부터 열고 앞서 입력한 회원 정보는 보존한다',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.goto('/?view=tools');
  const click=(name:string)=>page.getByRole('button',{name,exact:true}).click();
  await click('새 운동계획 만들기');
  await click('45분');
  await click('선택 자료');
  await expect(page.locator('.body-input')).toBeVisible();
  await click('시작으로');
  await click('기존 계획 검토하기');
  await expect(page.getByLabel('기존 계획 원문',{exact:true})).toBeVisible();
  await click('회원 정보');
  await expect(page.locator('#setup-member')).toBeVisible();
  await expect(page.getByLabel('회당 가능 시간 (분)',{exact:true})).toHaveValue('45');
  await expect(page.locator('.body-input')).toBeHidden();
});

test('운동 조건의 원문 수정은 접힌 운동 경험을 열고 해당 문장으로 이동한다',async({page})=>{
  await page.goto('/?view=tools');
  await page.getByRole('button',{name:'새 운동계획 만들기'}).click();
  await openMemberSections(page,'training');
  const experience=page.locator('#member-experience');
  await experience.fill('머신 체스트 프레스 제외');
  await page.locator('.member-training > summary').click();
  await openMemberSections(page,'check');
  await page.locator('.exercise-choices').getByRole('button',{name:'원문 수정',exact:true}).click();
  await expect(experience).toBeFocused();
  await expect(experience).toBeInViewport();
});
