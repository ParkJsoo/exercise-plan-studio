import { test, expect } from '@playwright/test';
import { seoulDate } from '../src/studio/model';

for(const width of [390,768,1440]) test(width+'px 회원 면담 · 일정과 출처를 빠르게 입력하고 확인할 항목에서 해당 칸으로 이동한다',async({page},info)=>{
  await page.setViewportSize({width,height:844});
  await page.goto('/');
  const field=(name:string)=>page.getByLabel(name,{exact:true});
  const click=(name:string)=>page.getByRole('button',{name,exact:true}).click();
  await click('케이스로 계획 만들기');
  const nav=page.getByRole('navigation',{name:'회원 입력 바로가기'});
  const prepare=async()=>{if(width<=1100)await click('계획 준비');};
  await prepare();
  await page.locator('.intake-todo').getByRole('button',{name:'나이'}).click();
  await expect(field('실제 나이')).toBeFocused();
  await field('실제 나이').fill('38');
  await click('5회');await click('60분');
  await field('주당 가능 횟수').fill('6');
  await expect(page.getByRole('button',{name:'5회',exact:true})).toHaveAttribute('aria-pressed','false');
  await click('5회');
  await page.getByText('최근 7일 운동·희망 일정 (선택)',{exact:true}).click();
  await field('희망 횟수 (주당)').fill('2');
  await field('희망 시간 이내 (회당 분)').fill('30');
  await field('운동 경험·수행 가능한 동작').fill('합성 사례 의자 동작 경험');
  await field('현재 활동·확인한 기능').fill('평일 주 2회 걷기');
  await nav.getByRole('button',{name:'장비'}).click();
  await expect(page.locator('#intake-gear')).toBeFocused();
  await page.getByRole('checkbox',{name:'의자',exact:true}).check();
  await nav.getByRole('button',{name:'확인'}).click();
  await expect(page.locator('#intake-check')).toBeFocused();
  const names=['기본 정보·환경','현재 증상·건강 확인','운동 제한'];
  await page.getByRole('button',{name:/오늘 회원 면담/}).click();
  for(const key of names) {
    await expect(field('확인 상태 · '+key)).toHaveValue('unknown');
    await expect(field('출처 · '+key)).toHaveValue('회원 면담');
    await expect(field('확인일 · '+key)).toHaveValue(seoulDate());
  }
  await field('내용 · 기본 정보·환경').fill('합성 실내 운동 공간 확인');
  for(const key of names) await field('확인 상태 · '+key).selectOption(key===names[0]?'confirmed':'not_applicable');
  await expect(page.locator('#intake-check')).toContainText('입력 완료 3 / 3');
  await nav.getByRole('button',{name:'기본'}).click();
  await click('5회');
  await expect(field('확인 상태 · 기본 정보·환경')).toHaveValue('confirmed');
  await prepare();
  const summary=page.locator('.setup-summary');
  await expect(summary).toContainText('희망 주 2회 · 회당 30분 이내');
  await expect(summary).toContainText('가능 상한 주 5회 · 회당 60분 이내');
  await expect(page.locator('.intake-todo')).toHaveCount(0);
  await field('계획 기간 (주)').fill('1');
  await page.screenshot({path:info.outputPath('intake.png')});
  expect(await page.evaluate(()=>document.body.scrollWidth)).toBeLessThanOrEqual(width);
  await click('초안 구성하기');
  if(width<=1100)await click('검토·확정');
  await click('현재 계획 재검토');
  await field('계획 확인자').fill('합성 담당자');
  await page.getByRole('checkbox',{name:/실행량·제한·부하/}).check();
  await click('회원용 계획 확정');
  await expect(page.locator('.member-output')).toContainText('전문가 확정');
});

test('출처 복사는 기존 기록과 상충을 보존하며 이전 제한 기록을 해제하지 않는다',async({page})=>{
  const field=(name:string)=>page.getByLabel(name,{exact:true});
  await page.goto('/');
  await page.getByRole('button',{name:'케이스로 계획 만들기'}).click();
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
});

test('계획 준비에서 확인 상태 이후에도 남은 내용·출처·확인일로 바로 이동한다',async({page})=>{
  await page.setViewportSize({width:1366,height:840});
  await page.goto('/');
  await page.getByRole('button',{name:'케이스로 계획 만들기'}).click();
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

test('시작 경로 전환 시 체성분 패널 대신 회원 정보를 열고 입력한 값은 보존한다',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.goto('/');
  const click=(name:string)=>page.getByRole('button',{name,exact:true}).click();
  await click('케이스로 계획 만들기');
  await click('45분');
  await click('선택 자료');
  await expect(page.locator('.body-input')).toBeVisible();
  await click('1 시작');
  await click('기존 계획 검토하기');
  await expect(page.locator('#setup-member')).toBeVisible();
  await expect(page.getByLabel('회당 가능 시간 (분)',{exact:true})).toHaveValue('45');
  await expect(page.locator('.body-input')).toBeHidden();
});
