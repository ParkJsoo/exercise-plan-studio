import { openMemberSections } from './memberSections';
import { expect, test, type Page } from '@playwright/test';

async function start(page:Page,width:number) {
  await page.setViewportSize({width,height:850});
  await page.goto('/?view=tools');
  await page.getByRole('button',{name:/새 운동계획 만들기/}).click();
  await openMemberSections(page,'check');
  await page.getByRole('button',{name:'재활 허용 범위 입력',exact:true}).click();
}

for(const width of [360,768,1440]) test(width+'px 허용표 · 누락 제한과 각 운동에 직접 이동해도 다른 행이나 확인 상태가 바뀌지 않는다',async({page},info)=>{
  await start(page,width);
  const field=(name:string)=>page.getByLabel(name,{exact:true});
  const click=(name:string)=>page.getByRole('button',{name,exact:true}).click();
  for(const name of ['프로토콜·수술/상태','프로토콜 버전','담당자 지시 출처','확인한 현재 단계','확인한 기능·동반 처치','다음 검토·진행 조건','허용 범위 확인자'])
    await field(name).fill('합성 대조 기록');
  await field('허용 범위 확인일').fill('2026-12-11');
  await field('담당자가 허용한 주당 세션 상한').fill('2');
  await page.locator('.rehab-next').click();
  await expect(field('금지·허용 범위와 중단 조건')).toBeFocused();
  await field('금지·허용 범위와 중단 조건').fill('표시선을 넘으면 중단');
  await click('허용 운동 추가');
  await field('운동 1').selectOption('walk');
  await field('지시 구분 1').selectOption('required');
  await expect(field('확인 세트 1')).toHaveCount(0);
  await field('확인 시간 (분) 1').fill('8');
  await field('확인 휴식 (초) 1').fill('0');
  for (const label of ['허용 강도·척도','허용 범위·수행 지시','확인 부하·결정 방법','확인 조절·중단 조건'])
    await field(label+' 1').fill('합성 확인 내용');
  await click('허용 운동 추가');
  await field('운동 2').selectOption('squat');
  await field('지시 구분 2').selectOption('optional');
  await expect(field('확인 시간 (분) 2')).toHaveCount(0);
  await field('확인 세트 2').fill('2');
  const status=field('프로토콜 확인 상태');
  await status.selectOption('confirmed');
  await page.locator('.rehab-index').getByRole('button',{name:/1\. 걷기/}).click();
  await expect(field('운동 1')).toBeFocused();
  await expect(field('운동 2')).toBeHidden();
  await page.locator('.rehab-index').getByRole('button',{name:/운동 2 확인 · 확인 반복/}).click();
  await expect(field('확인 반복 2')).toBeFocused();
  await page.locator(".rehab-index").evaluate(el=>el.scrollIntoView({block:"center"}));
  await page.screenshot({path:info.outputPath("orders.png")});
  await expect(status).toHaveValue('confirmed');
  await field('확인 반복 2').fill('7');
  await expect(status).toHaveValue('unknown');
  await click('전체 운동 펼치기');
  await expect(field('확인 시간 (분) 1')).toHaveValue('8');
  await expect(field('확인 휴식 (초) 1')).toHaveValue('0');
  await expect(field('확인 반복 2')).toHaveValue('7');
  await expect(field('확인 휴식 (초) 2')).toHaveValue('');
  await expect(field('지시한 주당 구성 횟수')).toHaveValue('');
  await click('제한·중단');
  await expect(field('금지·허용 범위와 중단 조건')).toBeFocused();
  await expect(field('금지·허용 범위와 중단 조건')).toHaveValue('표시선을 넘으면 중단');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
});

test('좌우 지시 · 첫 누락으로 이동하고 행을 지운 뒤 남은 운동의 측과 수치를 보존한다',async({page},info)=>{
  await start(page,390);
  const field=(name:string)=>page.getByLabel(name,{exact:true});
  const click=(name:string)=>page.getByRole('button',{name,exact:true}).click();
  for (const n of [1,2]) {
    await click('허용 운동 추가');
    await field('운동 '+n).selectOption('r1-slide');
    await field('지시 구분 '+n).selectOption('required');
    const row=page.locator('.order-fields').nth(n-1);
    await row.getByLabel('수행 방식').selectOption(n===1?'left':'right');
    await row.getByLabel(n===1?'왼쪽 세트':'오른쪽 세트',{exact:true}).fill(String(n));
  }
  const index=page.locator('.rehab-index');
  await index.getByRole('button',{name:/운동 2 확인 · 오른쪽 반복 수/}).click();
  await expect(field('오른쪽 세트당 반복')).toBeFocused();
  await field('오른쪽 세트당 반복').fill('6');
  await index.getByRole('button',{name:/1\. 탁자 위 수건 앞으로 밀기 · 왼쪽/}).click();
  await click('허용 운동 1 삭제');
  await expect(field('수행 방식')).toHaveValue('right');
  await expect(field('오른쪽 세트')).toHaveValue('2');
  await expect(field('오른쪽 세트당 반복')).toHaveValue('6');
  await expect(index).toContainText('오른쪽');
  await expect(index).not.toContainText('왼쪽');
  await expect(page.locator('.order-fields').getByRole('checkbox')).not.toBeChecked();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
});

test('자료 간 상충은 장비 설정과 허용 운동 교체 뒤에도 직접 대조하기 전까지 남는다',async({page})=>{
  await start(page,390);
  const field=(name:string)=>page.getByLabel(name,{exact:true});
  await page.getByRole('button',{name:'허용 운동 추가',exact:true}).click();
  await field('운동 1').selectOption('band-row');
  const status=field('프로토콜 확인 상태');
  await status.selectOption('conflict');
  await field('허용 1 · 밴드 저항·제품 등급').fill('합성 등급');
  await expect(status).toHaveValue('conflict');
  page.once('dialog',d=>d.accept());
  await field('운동 1').selectOption('walk');
  await expect(status).toHaveValue('conflict');
  await status.selectOption('confirmed');
  await field('확인 시간 (분) 1').fill('8');
  await expect(status).toHaveValue('unknown');
  await field('확인 상태 · 기본 정보·환경').selectOption('conflict');
  await field('실제 나이').fill('38');
  await expect(field('확인 상태 · 기본 정보·환경')).toHaveValue('conflict');
});
