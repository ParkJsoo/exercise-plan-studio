import {test,expect} from '@playwright/test';
import {storageAction} from './vaultTask';
import {actions,output} from './browserTask';

for(const width of [390,820,1320])test.describe(width+'px',()=>{
  test.use({viewport:{width,height:900},hasTouch:width<1000,
    isMobile:async({browserName},use)=>use(width<1000&&browserName!=='firefox')});
  test('기간 계획을 회전 후 수정하고 시간 초과를 해소하여 확정·재열기',async({page},info)=>{
    const {hit,button,field,fill,fits}=actions(page);
    await page.goto('/');
    await hit('케이스로 계획 만들기');
    await fill('실제 나이','35');await hit('2회');await hit('30분');
    await fill('운동 경험·수행 가능한 동작','걷기와 맨몸 스쿼트 경험');
    await fill('현재 활동·확인한 기능','출퇴근 걷기 주 3회 20분');
    await page.getByRole('checkbox',{name:'맨몸',exact:true}).check();
    for(const [label,value] of [['기본 정보·환경','실내 맨몸 운동 가능'],['현재 증상·건강 확인','현재 증상 없음'],['운동 제한','']]){
      await field('확인 상태 · '+label).selectOption(value?'confirmed':'not_applicable');
      if(value)await fill('내용 · '+label,value);
      await fill('출처 · '+label,'교육용 합성 사례');await fill('확인일 · '+label,'2026-12-14');
    }
    if(!await field('계획 시작일').isVisible())await hit('계획 준비');
    await fill('계획 시작일','2026-12-14');await fill('계획 기간 (주)','2');
    await hit('초안 구성하기');
    const walk=field('5번 걷기 시간 (분)');
    await expect(walk).toHaveValue('17');
    await page.setViewportSize({width:900,height:width});
    await fits();
    await page.setViewportSize({width,height:900});
    await walk.fill('25');
    if(await button('검토·확정').isVisible())await hit('검토·확정');
    await hit('현재 계획 재검토');
    await expect(page.getByText('회당 시간 제한 초과',{exact:true})).toBeVisible();
    await expect(button('회원용 계획 확정')).toBeDisabled();
    if(await button('계획·대안').isVisible())await hit('계획·대안');
    await hit('세션 대안');await fill('단축 후 목표 시간 (분 이하)','30');
    await hit('운동 시간 부족');await hit('대안 찾기');
    await expect(page.locator('.alternative-card')).toContainText('6세트 유지');
    await expect(page.locator('.alternative-card')).toContainText('17분 6초');
    await fits();
    await hit('적용하고 검토로 이동');
    await expect(page.getByText('확인한 명시 조건에서 충돌 없음',{exact:true})).toBeVisible();
    await fill('계획 확인자','교육용 합성 사례');
    const ack=page.getByRole('checkbox',{name:/실행량·제한·부하/});
    if(width<1000)await ack.tap();else await ack.check();
    await hit('회원용 계획 확정');
    const sheet=page.locator('.member-output');
    await expect(sheet).toContainText('17분 6초');
    await expect(button('PDF 파일 받기')).toBeInViewport();
    const text=await sheet.innerText();
    await output(page,info,'plan',5);
    await storageAction(page,'작업 저장');
    await page.reload();
    await storageAction(page,'저장한 작업 불러오기');
    await hit('4 회원용 확정본');
    await expect(sheet).toBeVisible();
    expect(await sheet.innerText()).toBe(text);
  });
});
