import { test, expect, type Page } from '@playwright/test';
import { actions } from './browserTask';

const api='**/api/v1/consultation/next';
const proposal={version:1,model:'gemma4:e4b',quotes:[],questionId:'minutes',reasonCode:'missingSetting'};
const wait=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms));
async function start(page:Page,alias=''){
  const {hit,fill}=actions(page);
  await page.goto('/?view=tools');
  await hit('상담 시작');
  if(alias)await fill('호칭 (저장 안 함)',alias);
  await hit('면담 시작');
  await expect(page.getByRole('checkbox',{name:'이 기기의 AI 사용'})).toHaveCount(0);
  const submit=async(text='운동 시작')=>{await fill('면담 답변',text);await hit('답변 기록');};
  const question=page.locator('.guided-question');
  return {...actions(page),submit,question};
}

test.describe('기기 내 AI 요청과 기본 질문',()=>{

  test('최신 답변만 보내며 AI 질문에 답변을 쓰다가 기본 정보를 바꿔도 같은 질문을 유지한다',async({page})=>{
    const bodies:unknown[]=[];
    await page.route(api,async r=>{
      bodies.push(r.request().postDataJSON());
      expect(r.request().headers()['x-studio-local']).toBe('1');
      await r.fulfill({json:proposal});
    });
    const {hit,fill,field,question,submit}=await start(page);
    await submit();
    await expect(question).toHaveAttribute('data-source','model');
    await expect(question).toHaveAttribute('data-topic','minutes');
    await fill('면담 답변','10분');
    await hit('기본 정보 수정');
    await fill('나이 (선택)','35');
    await hit('면담으로 돌아가기');
    await expect(question).toHaveAttribute('data-topic','minutes');
    await expect(field('면담 답변')).toHaveValue('10분');
    await hit('답변 기록');
    await expect(question).toHaveAttribute('data-source','rule');
    expect(bodies).toHaveLength(2);
    expect(bodies[1]).toMatchObject({latest:{asked:'minutes',text:'10분'}});
    expect(JSON.stringify(bodies[1])).not.toMatch(/운동 시작|35/);
    await expect(page.locator('.guided-fact').filter({hasText:'가능 시간'})).toContainText('10분');
  });

  for(const status of [422,429,503]){
    test(status+' 뒤 재시도해도 보이는 질문은 고정하고 답변을 중복 기록하지 않는다',async({page})=>{
      let calls=0;
      await page.route(api,r=>r.fulfill(++calls===1?{status,json:{}}:{json:proposal}));
      const {hit,submit,question}=await start(page);
      await submit();
      await hit('이 답변 다시 시도');
      await expect(page.getByRole('status').filter({hasText:'다른 추천'})).toBeVisible();
      await expect(question).toHaveAttribute('data-topic','place');
      await expect(page.locator('.guided-record article')).toHaveCount(1);
      await hit('면담 더보기');
      await hit('다른 질문');
      await expect(question).toHaveAttribute('data-source','model');
      await expect(question).toHaveAttribute('data-topic','minutes');
      expect(calls).toBe(2);
    });
  }

  for(const action of ['기본 질문 바로 사용','AI 중지','시간 초과','추가 메모','중단·인계']){
    test(action+' 후 늦은 추천이 질문·미제출 답변을 바꾸지 않는다',async({page})=>{
      let calls=0;
      await page.route(api,async r=>{
        ++calls;await wait(action==='시간 초과'?2400:700);
        await r.fulfill({json:proposal}).catch(()=>{});
      });
      const {hit,submit,question,field,fill,button}=await start(page);
      await submit();
      await expect(question).toHaveAttribute('data-source','waiting');
      if(action==='시간 초과')await expect(question).toHaveAttribute('data-source','rule');
      else {
        if(action==='AI 중지')await hit('면담 더보기');
        await hit(action);
      }
      if(action==='중단·인계')await hit('인계 취소');
      if(action==='AI 중지'){
        await hit('면담 더보기');
        await expect(button('AI 다시 사용')).toBeVisible();
      }
      const heading=question.locator('h3');
      const first=await heading.innerText();
      await wait(action==='기본 질문 바로 사용'?2100:800);
      await expect(heading).toHaveText(first);
      await expect(question).toHaveAttribute('data-source','rule');
      await fill('면담 답변','집');
      await expect(field('면담 답변')).toHaveValue('집');
      expect(calls).toBe(1);
    });
  }

  test('뒤늦게 추가한 호칭이 있으면 기존 제안과 선택을 해제한다',async({page})=>{
    await page.route(api,r=>r.fulfill({json:proposal}));
    const {submit,fill,hit,field,button,question}=await start(page);
    await submit('여울 걷기 시작 문의');
    await expect(question).toHaveAttribute('data-source','model');
    await hit('여기까지 정리');
    await field('반영 · 회원용 질문').check();
    await hit('기본 정보 수정');
    await fill('호칭 (저장 안 함)','여울');
    await hit('면담으로 돌아가기');
    await expect(field('반영 · 회원용 질문')).not.toBeChecked();
    await expect(field('회원용 질문')).toHaveValue('');
    await fill('회원용 질문','여울 걷기 문의');
    await field('반영 · 회원용 질문').check();
    await expect(button('선택한 내용 반영')).toBeDisabled();
    await fill('회원용 질문','걷기 문의');
    await expect(button('선택한 내용 반영')).toBeEnabled();
  });

  test('민감한 발화와 임시 호칭은 요청하지 않는다',async({page})=>{
    let calls=0;
    await page.route(api,async r=>{++calls;await r.abort();});
    const {submit,hit}=await start(page,'합성호칭');
    await submit('합성호칭 운동 시작');
    await expect(page.locator('.guided-question')).toHaveAttribute('data-topic','clarify');
    await hit('여기까지 정리');
    await expect(actions(page).field('회원용 질문')).toHaveValue('');
    expect(calls).toBe(0);
  });
});

test('빠른 답변은 한 번에 기록하고 취소하면 지연된 추천과 해당 답변만 제거한다',async({page})=>{
  let calls=0;
  await page.route(api,async r=>{
    ++calls;await wait(450);await r.fulfill({json:proposal}).catch(()=>{});
  });
  const {hit,field,button,question}=await start(page);
  await hit('운동 시작');
  await expect.poll(()=>calls).toBe(1);
  await hit('방금 답변 취소');
  await expect(question).toHaveAttribute('data-topic','purpose');
  await wait(520);
  await expect(page.locator('.guided-record article')).toHaveCount(0);
  await hit('면담 더보기');
  await hit('AI 중지');
  await hit('운동 시작');
  await field('면담 답변').fill('직접 쓴 기록');
  await expect(button('집')).toBeDisabled();
  await expect(button('방금 답변 취소')).toBeHidden();
  await field('면담 답변').fill('');
  await button('공원').dblclick();
  await expect(question).toHaveAttribute('data-topic','minutes');
  await hit('20분');
  await hit('방금 답변 취소');
  await expect(question).toHaveAttribute('data-topic','minutes');
  await expect(page.locator('.guided-record article')).toHaveCount(2);
  await hit('15분');
  await hit('실내 선호');
  await hit('산책');
  await hit('운동 처음');
  await hit('항목별 수정·선택');
  await field('회원용 질문').fill('첫 운동 문의');
  await field('반영 · 회원용 질문').check();
  await hit('방금 답변 취소');
  await hit('운동 처음');
  await expect(field('회원용 질문')).toHaveValue('첫 운동 문의');
  await expect(field('반영 · 회원용 질문')).not.toBeChecked();
  for(const [label,value] of Object.entries({'현재 활동':'산책','장소':'공원','가능 시간':'15분','선호·여건':'실내 선호','운동 경험':'운동 처음'})){
    await expect(field(label)).toHaveValue(value);
    await expect(field('반영 · '+label)).not.toBeChecked();
  }
  expect(calls).toBe(1);
});

test('빠른 답변을 취소하면 직접 바꾼 질문도 복원한다',async({page})=>{
  const {hit,field}=await start(page);
  await hit('면담 더보기');
  await hit('AI 중지');
  await hit('면담 더보기');
  await hit('질문 다듬기');
  await field('실제로 물은 질문').fill('먼저 어떤 걸 함께 볼까요?');
  await field('원래 질문과 같은 항목으로 기록').check();
  await hit('운동 시작');
  await hit('방금 답변 취소');
  await expect(field('실제로 물은 질문')).toHaveValue('먼저 어떤 걸 함께 볼까요?');
  await expect(field('원래 질문과 같은 항목으로 기록')).toBeChecked();
});

test('문의 답변을 정정하면 이전에 선택한 질문 문구를 폐기한다',async({page})=>{
  const {hit,field,submit}=await start(page);
  await submit('주말 요금이 궁금해요');
  await hit('항목별 수정·선택');
  await expect(field('회원용 질문')).toBeVisible();
  await hit('주말 요금은 어디서 확인하나요?');
  await hit('면담으로');
  await hit('면담 기록 보기 및 수정');
  await hit('회원용 질문 정정');
  await submit('평일 요금이 궁금해요');
  await hit('여기까지 정리');
  await expect(field('회원용 질문')).toHaveValue('평일 요금이 궁금해요');
  await hit('평일 요금은 어디서 확인하나요?');
  await hit('답변 원문 사용');
  await expect(field('회원용 질문')).toHaveValue('평일 요금이 궁금해요');
});

test('장소와 시간을 함께 확인한 뒤에는 대기 문구나 추가 호출 없이 선호로 이어진다',async({page})=>{
  let calls=0;
  await page.route(api,async r=>{
    calls++;
    await r.fulfill({json:{...proposal,questionId:'place'}});
  });
  const {submit,question}=await start(page);
  await submit('걷기는 어떻게 시작할까요?');
  await expect(question).toHaveAttribute('data-topic','place');
  await submit('집에서 20분 가능해요.');
  await expect(question).toHaveAttribute('data-topic','preference');
  await expect(page.locator('.guided-ai')).toHaveCount(0);
  expect(calls).toBe(1);
});
