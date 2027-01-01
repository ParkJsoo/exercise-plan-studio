import {test,expect} from '@playwright/test';
import {actions} from './browserTask';

const walk='51세 점심 후 걷기 시작 문의. 평소 출퇴근 걷기. 작년 요가. 회사 복도, 12분 가능. 점심 식후 6분 걷고 싶어요. 복도 개방 여부 확인.';
const hold='최근 입원 후 다시 걷기를 시작해도 될까요? 담당자 허용 범위 모름. 운동 보류.';
const jump='안내문 대조 후 확인란으로 이동';

for(const [width,height] of [[1440,860],[834,1112],[390,844]])test.describe('검토 안내 '+width,()=>{
  test.use({viewport:{width,height},hasTouch:width<1000});
  test('운동 보류와 확정 전 누락 기록을 구분하고 확인란에서 직접 확인한다',async({page})=>{
    const {hit,button,fill,fits}=actions(page);
    await page.goto('/?view=tools');
    await hit('메모로 상담 시작');
    await fill('회원이 한 말',hold);
    await page.getByRole('dialog').getByRole('button',{name:'운동 시작',exact:true}).click();
    await hit('운동 보류 · 설명 초안 검토');
    await fill('확인 상담자','합성 상담자');
    await hit('현재 상담 내용 검토');
    const overview=page.getByRole('status').filter({hasText:'실천 합의 없음'});
    await expect(overview).toContainText('확정 전 해결');
    await expect(overview).not.toContainText('보류 0개');
    await expect(button(jump)).toBeHidden();
    await hit('질문 기회 기록');
    await fill('방문자가 말한 내용·질문 기회 기록','추가 질문을 받았습니다.');
    await hit('현재 상담 내용 검토');
    await expect(overview).toContainText('현재 상담 검토 완료');
    await expect(button(jump)).toBeInViewport();
    await hit(jump);
    const ack=page.getByRole('checkbox',{name:/상담자로서 요점/});
    await expect(ack).toBeFocused();
    await expect(ack).not.toBeChecked();
    await expect(ack).toBeInViewport();
    await expect(button('방문자 안내문 확정')).toBeDisabled();
    await page.keyboard.press('Space');
    await hit('방문자 안내문 확정');
    await expect(page.getByLabel('방문자용 확정 안내문')).toContainText('설명·추가 확인 안내');
    await fits();
  });

  test('상담자 이름을 바꾸면 확인을 다시 받고 누락 시 확인란 이동을 숨긴다',async({page})=>{
    const {hit,button,fill,field,fits}=actions(page);
    await page.goto('/?view=tools');
    await hit('메모로 상담 시작');
    await fill('회원이 한 말',walk);
    await page.getByRole('button',{name:/운동 제한 모두 없음/}).click();
    await fill('직접 관찰한 내용','멈춰 쉬는 동작을 확인함');
    await fill('회원 답변','복도 사용 시간을 묻겠다고 답함');
    await page.getByRole('button',{name:/회원과 6분/}).click();
    await expect(field('검토 상담자')).toBeFocused();
    await expect(button(jump)).toBeHidden();
    await fill('검토 상담자','합성 상담자');
    await expect(button(jump)).toBeInViewport();
    await expect(page.getByRole('status').filter({hasText:'선택 1개'})).toBeVisible();
    await hit(jump);
    const ack=page.getByRole('checkbox',{name:/상담자로서 요점/});
    await expect(ack).toBeFocused();
    await expect(ack).not.toBeChecked();
    await expect(button('방문자 안내문 확정')).toBeInViewport();
    await ack.check();
    await expect(button('방문자 안내문 확정')).toBeEnabled();
    await field('검토 상담자').clear();
    await expect(ack).not.toBeChecked();
    await expect(button(jump)).toBeHidden();
    await expect(button('방문자 안내문 확정')).toBeDisabled();
    await fits();
  });
});
