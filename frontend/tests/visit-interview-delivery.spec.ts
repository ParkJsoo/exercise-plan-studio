import { test,expect } from '@playwright/test';
import { actions,expectRevisedWalk,output } from './browserTask';

test.describe('새 면담에서 확인한 판의 안내문과 전달 기록',()=>{
  for(const [width,height] of [[1366,880],[834,1112],[390,844]])test.describe(width+'px',()=>{
    test.use({viewport:{width,height},isMobile:width<1000,hasTouch:width<1000});

    for(const practice of [false,true])test(practice?'가능 시간과 합의한 운동 시간을 구분한다':'모델 연결 실패 뒤 요금 안내로 마친다',async({page},info)=>{
      const {hit,button,field,fill,fits}=actions(page);
      const q=page.locator('.guided-question');
      const answer=async(text:string)=>{
        await fill('면담 답변',text);
        await hit('답변 기록');
        await expect(page.locator('.guided-question, .guided-compare')).not.toHaveAttribute('data-source','waiting');
      };
      let calls=0;
      await page.route('**/api/v1/consultation/next',async route=>{
        ++calls;
        await route.abort('internetdisconnected');
      });
      await page.goto('/?view=tools');
      await hit('상담 시작');
      await hit('면담 시작');
      if(practice){
        await hit('면담 더보기');
        await hit('AI 중지');
        await answer('걷기는 어떻게 시작할까요?');
        await expect(q).toHaveAttribute('data-topic','place');
        await answer('집에서 20분 가능해요.');
        await expect(q).toHaveAttribute('data-topic','preference');
        await hit('걷기 선호');
        await hit('출퇴근 걷기');
        await hit('평지 보행 가능');
        await expect(page.locator('.guided-compare')).toBeVisible();
      }else{
        await answer('꾸준히 운동하고 싶은데 매번 그만둬요.');
        await expect(q).toHaveAttribute('data-topic','barrier');
        await expect(button('이 답변 다시 시도')).toBeVisible();
        await hit('면담 더보기');
        await hit('AI 중지');
        await answer('야근이 잦았어요.');
        await expect(q).toHaveAttribute('data-topic','availability');
        await answer('오늘은 주말 요금만 궁금해요.');
        await expect(page.locator('.guided-compare')).toBeVisible();
      }
      await expect(q).toHaveCount(0);
      await expect(page.getByRole('heading',{name:'면담 내용 확인'})).toBeVisible();
      await hit('항목별 수정·선택');
      await field('방문 이유 선택').selectOption(practice?'운동 시작':'시설·이용 문의');
      if(!practice){
        await expect(field('회원용 질문')).toHaveValue('오늘은 주말 요금만 궁금해요.');
        await hit('주말 요금은 어디서 확인하나요?');
        await expect(field('회원용 질문')).toHaveValue('주말 요금은 어디서 확인하나요?');
        await expect(field('반영 · 회원용 질문')).not.toBeChecked();
      }
      await field('반영 · 회원용 질문').check();
      if(practice)for(const label of ['장소','가능 시간','현재 활동','운동 경험','선호·여건'])
        await field('반영 · '+label).check();
      await hit('선택한 내용 반영');
      expect(calls).toBe(practice?0:1);
      if(practice){
        await expect(button('정보·측정')).toHaveAttribute('aria-pressed','true');
        await fill('나이 (선택)','43');
        await expect(field('가능 시간 (분)')).toHaveValue('20');
        await page.getByRole('button',{name:/이 답변으로 활동 여건 확인/}).click();
        await hit('걷기 선호 · 이번 상담에 적용');
        await hit('현재 불편 없음 확인');
        await hit('운동 제한 없음 확인');
        await field('이 장소에서 할 운동 추가').selectOption('walk');
        await hit('저녁 식사 후');
        await expect(field('언제 시작할지')).toHaveValue('저녁 식사 후');
        await expect(field('행동에 드는 시간 (분)')).toHaveValue('');
        await expect(button('이 문구로 작성하기')).toBeVisible();
        await hit('이 문구로 작성하기');
        await fill('행동에 드는 시간 (분)','7');
        await fill('현장 수행 확인','합성 관찰 기록');
        await hit('저녁 식사 후');
        await expect(field('현장 수행 확인')).toHaveValue('합성 관찰 기록');
        await hit('합의한 행동으로 선택하고 검토 준비');
      }else{
        await expect(field('오늘 상담의 요점')).toBeVisible();
        await fill('먼저 확인하거나 다시 상담할 내용','체육관 안내 데스크에서 주말 요금을 확인하세요.');
      }
      await fill('오늘 상담의 요점',practice?'저녁 식사 후 집에서 걷기로 했어요.':'요금 확인 방법을 안내했습니다.');
      await fill('확인 상담자','합성');
      await fill('방문자가 말한 내용·질문 기회 기록','합성 내부 기록');
      await hit('현재 상담 내용 검토');
      await expect(page.getByText(/상담자로서 안내문의 요점/)).toBeVisible();
      await hit('확인하고 안내문 확정');
      const guide=field('방문자용 확정 안내문');
      await expect(guide).not.toContainText(/야근|매번|합성 내부|합성 관찰|기본 질문|AI 추천/);
      if(practice)await expectRevisedWalk(guide,20,7);
      else{
        await expect(guide).toContainText('체육관 안내 데스크');
        await expect(guide).toContainText('합의한 실행 행동은 없습니다');
      }
      await output(page,info,practice?'walk':'fees',1);
      await hit('전달 기록으로 이동');
      await hit('상담자가 PDF 전달');
      await hit('실제 전달 확인 기록');
      await expect(button('안내문 1판 · 전달 확인')).toBeVisible();
      await fits();
    });
  });
});

test('면담 여건을 한 번에 확인한 뒤 나이를 입력해도 활동 기록만 유지한다',async({page})=>{
  const {hit,field,button}=actions(page);
  await page.goto('/?view=tools');
  for(const name of ['상담 시작','면담 시작','면담 더보기','AI 중지','운동 시작','집','20분',
    '걷기 선호','출퇴근 걷기','평지 보행 가능','질문과 운동 여건 확인·반영'])await hit(name);
  await field('나이 (선택)').pressSequentially('43');
  await expect(field('나이 (선택)')).toHaveValue('43');
  await expect(page.getByText(/활동 여건 확인함/)).toBeDisabled();
  await expect(button('현재 불편 없음 확인')).toHaveAttribute('aria-pressed','false');
  await expect(button('운동 제한 없음 확인')).toHaveAttribute('aria-pressed','false');
  await field('가능 시간 (분)').fill('15');
  await expect(page.getByRole('button',{name:/이 답변으로 활동 여건 확인/})).toBeEnabled();
});

test('요금 안내는 원문과 전달할 질문을 대조하고 직접 확정한다',async({page})=>{
  const {hit,button,fill,field}=actions(page);
  await page.goto('/?view=tools');
  await hit('상담 시작');await hit('면담 시작');
  await fill('면담 답변','오늘은 주말 요금만 궁금해요.');await hit('답변 기록');
  await expect(page.locator('.guided-summary')).toContainText('오늘은 주말 요금만 궁금해요.');
  await expect(page.locator('.guided-summary')).toContainText('주말 요금은 어디서 확인하나요?');
  await hit('질문 확인하고 안내 작성');
  await hit('현재 상담 내용 검토');
  await expect(button('확인하고 안내문 확정')).toBeDisabled();
  await hit('상담 내용 수정');
  await fill('오늘 상담의 요점','주말 요금 확인 방법을 안내했습니다.');
  await fill('먼저 확인하거나 다시 상담할 내용','체육관 안내 데스크에서 요금을 확인하세요.');
  await fill('확인 상담자','합성');await fill('방문자가 말한 내용·질문 기회 기록','합성 내부');
  await hit('현재 상담 내용 검토');
  await expect(field('방문자용 확정 안내문')).toHaveCount(0);
  await hit('확인하고 안내문 확정');
  await expect(field('방문자용 확정 안내문')).toContainText('주말 요금은 어디서 확인하나요?');
});

test('원문에 미확인·추가 조건이 있으면 여건 전체를 한 번에 확인하지 않는다',async({page})=>{
  for(const [setting,activity,note] of [
    ['집에서 20분 가능해요. 달리기는 제외해 주세요.','출퇴근 걷기',''],
    ['집에서 20분 가능해요. 주말에만 할 수 있어요.','출퇴근 걷기',''],
    ...['잘 모름','알 수 없음','미응답','-','불명'].map(value=>['집에서 20분 가능해요.',value,'']),
    ['집에서 20분 가능해요.','출퇴근 걷기','걷기는 싫어요.']
  ]){
    const {hit,field,fill}=actions(page);
    await page.goto('/?view=tools');
    for(const name of ['상담 시작','면담 시작','면담 더보기','AI 중지','운동 시작'])await hit(name);
    await fill('면담 답변',setting);await hit('답변 기록');
    await hit('걷기 선호');
    if(note){
      await hit('면담 더보기');await hit('추가 메모');await fill('면담 답변',note);await hit('답변 기록');
    }
    await fill('면담 답변',activity);await hit('답변 기록');
    await hit('평지 보행 가능');
    await expect(field('방문 이유 선택')).toBeVisible();
    await expect(page.locator('.guided-summary')).toHaveCount(0);
    await expect(field('반영 · 회원용 질문')).not.toBeChecked();
  }
});

test('방문 이유가 명확하지 않으면 질문을 보여 주고 이유만 선택받는다',async({page})=>{
  const {hit,fill,field,button}=actions(page);
  await page.goto('/?view=tools');
  for(const name of ['상담 시작','면담 시작','면담 더보기','AI 중지'])await hit(name);
  await fill('면담 답변','체력을 키우고 싶어요.');
  for(const name of ['답변 기록','집','20분','실내 선호','출퇴근 걷기','평지 보행 가능'])await hit(name);
  await expect(button('질문과 운동 여건 확인·반영')).toBeDisabled();
  await field('방문 이유 선택').selectOption('생활 속 활동 방법');
  await expect(button('질문과 운동 여건 확인·반영')).toBeEnabled();
  await hit('항목별 수정·선택');
  await expect(field('방문 이유 선택')).toHaveValue('생활 속 활동 방법');
  await expect(field('반영 · 회원용 질문')).not.toBeChecked();
});

test('시설 안내 두 칸은 상담자가 선택한 뒤에만 채우고 주제가 바뀌면 직접 고친 부분만 유지한다',async({page})=>{
  const {hit,field,button,fill}=actions(page);
  await page.goto('/?view=tools');
  for(const name of ['상담 시작','면담 시작','다른 문의','주말 운영 시간 문의','질문 확인하고 안내 작성'])await hit(name);
  const summary=field('오늘 상담의 요점'), check=field('먼저 확인하거나 다시 상담할 내용');
  await expect(summary).toHaveValue('');
  await expect(check).toHaveValue('');
  await summary.fill('직접 작성');
  await expect(button('안내 문구 사용')).toHaveCount(0);
  await summary.clear();
  await hit('안내 문구 사용');
  await expect(summary).toHaveValue('주말 운영 시간 확인 방법을 안내했습니다.');
  await expect(check).toHaveValue('이용할 체육관 안내 데스크에서 주말 운영 시간을 확인하세요.');
  await expect(field('방문자가 말한 내용·질문 기회 기록')).toHaveValue('');
  await check.fill('이용할 시설에 직접 문의하세요.');
  await hit('오늘 질문');
  await fill('오늘 해결할 질문','평일 회비는 어디서 확인하나요?');
  await hit('검토 준비');
  await expect(summary).toHaveValue('');
  await expect(check).toHaveValue('이용할 시설에 직접 문의하세요.');
  await expect(button('안내 문구 사용')).toHaveCount(0);
});
