import {test,expect} from '@playwright/test';
import {storageAction} from './vaultTask';
import {actions,output} from './browserTask';

for(const width of [390,820,1320])test.describe(width+'px',()=>{
  test.use({viewport:{width,height:900},hasTouch:width<1000,
    isMobile:async({browserName},use)=>use(width<1000&&browserName!=='firefox')});
  test('1회 상담을 설명 안내로 확정하고 저장 후 전달 기록과 방문자를 분리',async({page},info)=>{
    const {hit,button,field,fill,fits}=actions(page);
    await page.goto('/');
    await hit('1회 상담·실천 안내');
    await fill('방문 이유','실천할 여건 확인');
    await fill('오늘 해결할 질문','어떤 점부터 확인하면 될까요?');
    if(await button('검토 준비').isVisible())await hit('검토 준비');
    await fill('오늘 상담의 요점','실내에서 시작할 여건을 함께 확인했습니다.');
    await fill('먼저 확인하거나 다시 상담할 내용','담당자와 허용한 범위를 확인하세요.');
    await fill('방문자가 말한 내용·질문 기회 기록','합성 내부 기록');
    await fill('확인 상담자','합성 상담자');
    await hit('현재 상담 내용 검토');
    await expect(page.getByLabel('방문자용 안내문 미리보기')).toContainText('미확정 초안');
    await page.getByRole('checkbox',{name:/상담자로서 요점/}).check();
    await hit('방문자 안내문 확정');
    const guide=page.locator('.visit-guide');
    await expect(guide).toContainText('설명·추가 확인 안내');
    await expect(guide).not.toContainText('합성 내부 기록');
    await output(page,info,'visit',1);
    await expect(button('안내문 1판 · 미전달')).toBeVisible();
    await field('실제 전달 방식').selectOption('screen');
    await fill('전달 확인자','합성 상담자');
    await hit('실제 전달 확인 기록');
    await storageAction(page,'이 상담 저장');
    await hit('다음 방문자 시작');await hit('현재 화면 닫고 전환');
    await expect(field('방문 이유')).toHaveValue('');
    await expect(guide).toHaveCount(0);
    await hit('보관한 상담 열기');
    await page.getByRole('button',{name:/보관 번호 .* 열기/}).click();
    await hit('현재 화면 닫고 전환');
    await expect(button('안내문 1판 · 전달 확인')).toBeVisible();
    await fits();
  });
});
