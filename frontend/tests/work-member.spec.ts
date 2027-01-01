import {expect,test} from '@playwright/test';
import {actions} from './browserTask';

for(const width of [390,820,1101,1440])test.describe(width+'px 상담·검토',()=>{
  const compact=width<=1100;
  test.use({viewport:{width,height:900},hasTouch:compact});
  test('회원 조건 확인과 재검토 후 선택한 회차와 편집값을 유지한다',async({page},info)=>{
    const {hit,button,field,fill,fits}=actions(page);
    await page.goto('/?view=tools');
    await hit('새 운동계획 만들기');
    await fill('실제 나이','35');
    await hit('2회');
    await hit('30분');
    if(compact)await hit('계획 준비');
    await hit('운동계획 초안 만들기');
    await hit('다음 회차');
    const date=await field('세션 날짜').inputValue();
    const picker=field('상담할 회차');
    const position=await picker.boundingBox();
    const edit=compact?'회원 정보':'회원 정보 확인·수정';
    const member=page.locator('#work-member');
    await hit(edit);
    await expect(member).toBeFocused();
    await expect(member.getByRole('heading',{name:'회원 정보 수정'})).toBeInViewport();
    if(!compact)expect((await picker.boundingBox())!.y).toBeCloseTo(position!.y,0);
    await page.screenshot({path:info.outputPath('member.png')});
    for(const [link,selector] of [['경험·장비','#work-training'],['건강·제한','#work-check'],['기본·일정','#intake-basics']]){
      await hit(link);
      const target=member.locator(selector);
      await expect(target).toBeFocused();
      await expect(target).toBeInViewport();
      if(!compact)expect((await picker.boundingBox())!.y).toBeCloseTo(position!.y,0);
      await fits();
      await page.screenshot({path:info.outputPath(selector.slice(1)+'.png')});
    }
    await hit('건강·제한');
    const health=field('확인 상태 · 현재 증상·건강 확인');
    await health.focus();
    for(const size of [{width:compact?1180:820,height:820},{width,height:900}]){
      await page.setViewportSize(size);
      await expect(health).toBeFocused();
      await expect.poll(()=>health.evaluate(control=>{
        const {left,top,width,height}=control.getBoundingClientRect();
        return document.elementFromPoint(left+width/2,top+height/2)===control;
      })).toBe(true);
    }
    await hit('기본·일정');
    await fill('회당 가능 시간 (분)','20');
    await expect(member.getByText(/조건이 바뀌었습니다/)).toBeVisible();
    if(compact)await hit('계획으로 돌아가기');
    else await page.keyboard.press('Escape');
    await expect(member).toBeHidden();
    await expect(compact?page.locator('#work-plan'):button(edit)).toBeFocused();
    await expect(field('세션 날짜')).toHaveValue(date);
    if(!compact) {
      await page.locator('.storage-tools').scrollIntoViewIfNeeded();
      await expect(button('전체 계획 검토')).toBeInViewport({ratio:1});
    }
    await hit(edit);
    await expect(field('회당 가능 시간 (분)')).toHaveValue('20');
    await fill('회당 가능 시간 (분)','19');
    await hit('수정 후 재검토');
    await expect(member).toBeHidden();
    await expect(page.locator('#work-review')).toBeFocused();
    await expect(page.locator('.review-heading')).toBeInViewport();
    await page.setViewportSize({width:compact?1180:820,height:820});
    await expect(member).toBeHidden();
    await expect(page.locator('.review-heading')).toBeInViewport();
    await fits();
    await page.screenshot({path:info.outputPath('rotate.png')});
    await page.setViewportSize({width,height:900});
    const session=button('해당 세션 보기').first();
    await session.click();
    await expect(picker).toBeInViewport({ratio:1});
    expect(await picker.evaluate(control=>{
      const {left,top,width,height}=control.getBoundingClientRect();
      return document.elementFromPoint(left+width/2,top+height/2)===control;
    })).toBe(true);
  });
});

test('검토에서 회원 기록을 확인한 뒤 누른 버튼으로 돌아온다',async({page})=>{
  const {hit,button,fill,field}=actions(page);
  await page.setViewportSize({width:1280,height:800});
  await page.goto('/?view=tools');
  await hit('새 운동계획 만들기');
  await fill('실제 나이','41');
  for(const choice of ['2회','30분','출퇴근 걷기','맨몸 스쿼트 경험','집','맨몸','기본 정보와 운동 여건 확인',
    '현재 불편한 증상 없음 확인','운동 제한 없음 확인'])await hit(choice);
  await hit('운동계획 초안 만들기');
  await hit('전체 계획 검토');
  await hit('확정 항목으로 이동');
  await hit('건강 기록 수정');
  await expect(field('확인 상태 · 현재 증상·건강 확인')).toBeFocused();
  await hit('검토로 돌아가기');
  await expect(button('건강 기록 수정')).toBeFocused();
  await expect(button('건강 기록 수정')).toBeInViewport();
  await expect(page.locator('#work-member')).toBeHidden();
});
