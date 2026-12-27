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
      await page.goto('/');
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
        await fill('언제 시작할지','저녁 식사 후');
        await page.getByText('걷기 안내 문구 선택',{exact:true}).click();
        await hit('이 문구로 작성하기');
        await fill('행동에 드는 시간 (분)','7');
        await fill('현장 수행 확인','합성 관찰 기록');
        await hit('합의한 행동으로 선택하고 검토 준비');
      }else{
        await expect(field('오늘 상담의 요점')).toBeVisible();
        await fill('먼저 확인하거나 다시 상담할 내용','체육관 안내 데스크에서 주말 요금을 확인하세요.');
      }
      await fill('오늘 상담의 요점',practice?'저녁 식사 후 집에서 걷기로 했어요.':'요금 확인 방법을 안내했습니다.');
      await fill('확인 상담자','합성');
      await fill('방문자가 말한 내용·질문 기회 기록','합성 내부 기록');
      await hit('현재 상담 내용 검토');
      if(await button('안내문 대조 후 확인란으로 이동').isVisible())await hit('안내문 대조 후 확인란으로 이동');
      await page.getByRole('checkbox',{name:/상담자로서 요점/}).check();
      await hit('방문자 안내문 확정');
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
