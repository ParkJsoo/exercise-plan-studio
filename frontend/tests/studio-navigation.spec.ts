import { expect, test } from '@playwright/test';
import { storageAction } from './vaultTask';

test('빈 계획 보관함에서는 비밀번호를 만들지 않고 새 작업을 시작할 수 있다',async({page})=>{
  await page.goto('/?view=tools');
  await page.getByRole('button',{name:'저장한 운동계획'}).click();
  await expect(page.getByText('이 브라우저에 저장한 운동계획이 없습니다.')).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button',{name:'새 운동계획 만들기'}).click();
  await expect(page.locator('#member-heading')).toBeFocused();
  await expect(page.getByText('이 브라우저에 저장한 운동계획이 없습니다.')).toBeHidden();
});

test('상단에서 저장하고 다시 수정하면 홈에서도 미저장 상태가 보인다',async({page})=>{
  await page.goto('/?view=tools');
  const button=(name:string)=>page.getByRole('button',{name,exact:true});
  await button('새 운동계획 만들기').click();
  const age=page.getByLabel('실제 나이',{exact:true});
  const save=button('이 기기에 저장');
  await age.fill('40');
  await expect(save).toHaveAccessibleDescription('저장하지 않은 변경');
  await storageAction(page,'이 기기에 저장');
  const notice=page.getByText(/현재 초안·확정 이력·확인값을 이 브라우저에 저장했습니다/);
  await expect(notice).toBeVisible();
  await expect(save).toHaveAttribute('data-dirty','false');
  await age.fill('41');
  await expect(notice).toBeHidden();
  await button('시작으로').click();
  await expect(page.locator('.case-context')).toContainText('저장하지 않은 변경');
  await button('계획 조건').click();
  await expect(age).toHaveValue('41');
  await page.reload();
  await storageAction(page,'저장한 운동계획');
  await expect(age).toHaveValue('40');
});

for(const width of [390,820,1440])test(width+'px 계획에서 상담으로 전환할 때 선택한 메모 경로와 취소 위치를 유지한다',async({page})=>{
  await page.setViewportSize({width,height:850});
  const button=(name:string)=>page.getByRole('button',{name,exact:true});
  await page.goto('/?view=tools');
  await button('기존 계획 검토하기').click();
  await page.getByLabel('기존 계획 원문',{exact:true}).fill('걷기 10분');
  await button('시작으로').click();
  const memo=button('메모로 상담 시작');
  await memo.click();
  await expect(page.getByRole('region',{name:'상담 전환 확인'})).toBeFocused();
  await expect(button('새 회원 시작')).toBeHidden();
  await expect(button('저장본·백업')).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(memo).toBeFocused();
  await memo.click();
  await button('저장하지 않고 상담 시작').click();
  await expect(page.getByLabel('회원이 한 말',{exact:true})).toBeFocused();
});
