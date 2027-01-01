import { test, expect } from '@playwright/test';
import { actions } from './browserTask';

test.describe('새 면담에서 상담 초안으로',()=>{
  test.beforeEach(async({page})=>{
    await page.route('**/api/v1/consultation/next',r=>r.fulfill({json:{
      version:1,model:'gemma4:e4b',quotes:[],questionId:null,reasonCode:'abstain',
    }}));
  });
  for(const [width,height] of [[1366,880],[834,1112],[390,844]])test.describe(width+'px',()=>{
    test.use({viewport:{width,height},hasTouch:width<1000,isMobile:width<1000});
    test('면담 중 부분 정정과 선별 적용',async({page},info)=>{
      const {hit,fill,field,button,fits}=actions(page);
      await page.goto('/?view=tools');
      await hit('상담 시작');
      await hit('면담 시작');
      const answer=async(text:string)=>{
        await fill('면담 답변',text);
        await hit('답변 기록');
        await expect(page.locator('.guided-question')).not.toHaveAttribute('data-source','waiting');
      };
      await answer('매번 헬스장을 한 달도 못 다녀요. 꾸준히 하고 싶어요.');
      await expect(page.locator('.guided-question')).toHaveAttribute('data-topic','barrier');
      await answer('야근이 많고 토요일 오전에 집에서 20분 가능해요.');
      await expect(page.locator('.guided-question')).toHaveAttribute('data-topic','preference');
      await page.evaluate(()=>window.scrollTo(0,0));
      await page.screenshot({path:info.outputPath('interview.png'),fullPage:true});
      await fits();
      await hit('면담 기록 보기 및 수정');
      await hit('가능 시간 정정');
      await fill('면담 답변','10분');
      if(width===834){
        await page.setViewportSize({width:1112,height:834});
        await expect(field('면담 답변')).toHaveValue('10분');
        await fits();
        await page.setViewportSize({width,height});
      }
      await hit('여기까지 정리');
      await expect(field('면담 답변')).toHaveValue('10분');
      await hit('답변 기록');
      await hit('여기까지 정리');
      await expect(field('가능 시간')).toHaveValue('10분');
      await expect(field('장소')).toHaveValue('집');
      await field('방문 이유 선택').selectOption('운동 시작');
      await page.getByRole('checkbox',{name:/운동 여건 .*함께 선택/}).check();
      await expect(field('반영 · 회원용 질문')).not.toBeChecked();
      await field('반영 · 회원용 질문').check();
      for(const key of ['가능 시간','장소'])await expect(field('반영 · '+key)).toBeChecked();
      await expect(field('가능 시간')).toHaveValue('10분');
      await fits();
      await hit('선택한 내용 반영');
      await expect(field('오늘 해결할 질문')).toHaveValue(/꾸준히/);
      await expect(button('면담으로 이어가기')).toHaveCount(0);
      await expect(button('정보·측정')).toHaveAttribute('aria-pressed','true');
      await expect(field('가능 시간 (분)')).toHaveValue('10');
      await expect(field('가능한 장소 직접 기록')).toHaveValue('집');
      await hit('항목별 출처와 상세 기록 열기');
      await expect(field('내용 · 활동·실천 여건')).toBeVisible();
      await field('확인 상태 · 활동·실천 여건').selectOption('confirmed');
      await expect(field('내용 · 활동·실천 여건')).toBeVisible();
      await expect(field('가능한 장소')).toHaveValue('집');
      await fits();
    });
  });
  test('다듬은 질문과 뒤늦은 비공유 의사를 대조하고 진행 중 입력을 보존한다',async({page})=>{
    const {hit,fill,field,button}=actions(page);
    await page.goto('/?view=tools');
    await hit('상담 시작');
    await hit('면담 시작');
    await fill('면담 답변','운동 시작');
    await hit('답변 기록');
    await hit('면담 더보기');
    await hit('질문 다듬기');
    await fill('실제로 물은 질문','어떤 활동을 좋아하세요?');
    await fill('면담 답변','요가');
    await hit('답변 기록');
    await expect(page.locator('.guided-fact')).not.toContainText(['요가']);
    await hit('여기까지 정리');
    await field('반영 · 회원용 질문').check();
    await hit('면담으로');
    await fill('면담 답변','가'.repeat(1024)+' 방금 내용은 안내문에 남기지 마세요.');
    await hit('답변 기록');
    await hit('여기까지 정리');
    await expect(field('회원용 질문')).toHaveValue('');
    await expect(field('반영 · 회원용 질문')).not.toBeChecked();
    await fill('회원용 질문','운동 시작');
    await field('반영 · 회원용 질문').check();
    await expect(button('선택한 내용 반영')).toBeDisabled();
    await fill('회원용 질문','안내할 항목');
    await expect(button('선택한 내용 반영')).toBeEnabled();
  });
  test('미확인 제한과 보류를 건너뛰지 않고 정리한다',async({page})=>{
    const {hit,fill,field,button}=actions(page);
    await page.goto('/?view=tools');
    await hit('상담 시작');
    await hit('면담 시작');
    await fill('면담 답변','걷기 금지. 오늘은 운동을 정하지 않을래요.');
    await hit('답변 기록');
    await hit('여기까지 정리');
    await expect(button('선택한 내용 반영')).toBeDisabled();
    await page.getByRole('checkbox',{name:/운동 보류 의사/}).check();
    await field('제한 단서 처리').selectOption('pending');
    await fill('미확인 제한 메모','걷기 제한 확인 전');
    await expect(page.getByLabel('반영할 변경')).toContainText('운동 보류');
    await hit('선택한 내용 반영');
    await expect(field('오늘 해결할 질문')).toHaveValue('');
  });
});

test('말한 시간은 한 번에 확인하거나 고치고 이미 답한 운동 경험은 건너뛴다',async({page})=>{
  const {hit,button,field,fill}=actions(page);
  await page.goto('/?view=tools');
  await hit('상담 시작');
  await hit('면담 시작');
  await fill('면담 답변','운동을 시작하고 싶어요. 평일 퇴근 후 집에서 25분 정도 가능하고 운동은 처음이에요.');
  await hit('답변 기록');
  await expect(page.locator('.guided-question h3')).toContainText('25분 정도');
  await expect(button('25분')).toBeVisible();
  await hit('20분');
  await hit('걷기 선호');
  await hit('출퇴근 걷기');
  await expect(page.locator('.guided-compare')).toBeVisible();
  await hit('방금 답변 취소');
  await expect(page.locator('.guided-question')).toHaveAttribute('data-topic','activity');
  await hit('출퇴근 걷기');
  await expect(field('가능 시간')).toHaveValue('20분');
  await expect(field('운동 경험')).toHaveValue('운동은 처음이에요');
});
