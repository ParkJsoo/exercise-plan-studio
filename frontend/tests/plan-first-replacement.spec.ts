import { expect, test } from '@playwright/test';

for(const width of [390,820,1440])test.describe(width+'px 운동 교체',()=>{
  const compact=width<=1100;
  test.use({viewport:{width,height:840},hasTouch:compact});

  test('대안 적용 후 교체한 운동의 빈 분량부터 입력하고 원문을 재대조한다',async({page})=>{
    const button=(name:string)=>page.getByRole('button',{name,exact:true});
    const click=(name:string)=>button(name).click();
    const field=(name:string)=>page.getByLabel(name,{exact:true});
    await page.goto('/?view=tools');
    await click('기존 계획 검토하기');
    const source='2027-01-04\n맨몸 스쿼트 2세트 8회; 휴식 75초';
    await field('기존 계획 원문').fill(source);
    if(compact) await click('회원 정보');
    await field('실제 나이').fill('47');
    for(const name of ['2회','30분','산책','맨몸 스쿼트 경험','집','맨몸','의자',
      '기본 정보와 운동 여건 확인','현재 불편한 증상 없음 확인','운동 제한 없음 확인']) await click(name);
    if(compact) await click('계획 준비');
    await field('계획 시작일').fill('2027-01-04');
    await field('계획 기간 (주)').fill('2');
    await click('원문 읽고 확인하기');
    await field('운동 목적').fill('하체 밀기');
    await field('강도·척도').fill('자각적 노력 0~10 중 4');
    await field('부하 또는 현장 부하 결정 방법').fill('맨몸 동작을 확인하며 결정');
    await field('수행 설명').fill('편한 범위에서 앉았다 일어나기');
    await field('조절·중단·재확인 조건').fill('불편하면 중단하고 담당자 확인');
    const compared=page.getByRole('checkbox',{name:/원문과 일정/});
    await compared.check();
    await click('운동 대안 비교');
    await field('바꾸려는 이유').fill('의자 지지로 균형 보조');
    await click('대안 찾기');
    await page.locator('.alternative-card').filter({hasText:'의자 앉았다 일어나기'})
      .getByRole('button',{name:'적용하고 상담 계속'}).click();
    await expect(compared).not.toBeChecked();
    const jump=button('세트·반복·휴식 입력');
    await expect(jump).toBeInViewport();
    await expect(page.locator('.alternative-undo')).toBeFocused();
    await jump.press('Enter');
    await expect(field('세트')).toBeFocused();
    await expect(field('세트')).toBeInViewport();
    await expect(page.locator('.dose-caption')).toContainText('세트·반복·휴식 입력 필요');
    for(const [key,value] of [['세트','2'],['세트당 반복','6'],['세트 사이 휴식 (초)','80']]){
      await expect(field(key)).toHaveValue('');
      await field(key).fill(value);
      await expect(field(key)).toBeInViewport();
    }
    await expect(jump).toHaveCount(0);
    await expect(page.locator('.dose-caption')).toContainText('2세트 × 6회');
    await expect(page.locator('.source-review pre')).toHaveText(source);
    await click('전체 계획 검토');
    await expect(page.locator('.review-status')).toContainText('확정 전 해결 1건');
    await expect(button('회원용 계획 확정')).toHaveCount(0);
    if(compact) await click('계획·대안');
    await compared.check();
    await click('전체 계획 검토');
    await expect(page.locator('.review-status')).toContainText('현재 버전 검토 완료');
    await click('확정 항목으로 이동');
    await field('계획 확인자').fill('합성 확인자');
    await page.getByRole('checkbox',{name:/실행량·제한·부하/}).check();
    await click('회원용 계획 확정');
    await click('회원에게 보여주기');
    const viewer=page.getByRole('dialog',{name:'회원용 회차 안내'});
    const movement=viewer.getByRole('button',{name:/의자 앉았다 일어나기/});
    await expect(movement).toHaveAttribute('aria-expanded','true');
    await expect(movement).toContainText('2세트 × 6회');
    await expect(movement).toContainText('휴식 80초');
    await expect(viewer.getByText('강도',{exact:true})).toBeVisible();
    await expect(viewer.getByText('조절·중단',{exact:true})).toBeVisible();
    await expect(viewer.getByRole('button',{name:'모두 접기'})).toHaveCount(0);
    await movement.click();
    await expect(movement).toHaveAttribute('aria-expanded','false');
  });
});
