import { test, expect, type Page } from '@playwright/test';
import { actions } from './browserTask';

const api='**/api/v1/consultation/next';
const proposal={version:1,model:'gemma4:e4b',quotes:[],questionId:'minutes',reasonCode:'missingSetting'};
const wait=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms));
async function start(page:Page,alias=''){
  const {hit,fill}=actions(page);
  await page.goto('/');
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
      else await hit(action);
      if(action==='중단·인계')await hit('인계 취소');
      if(action==='AI 중지')await expect(button('AI 다시 사용')).toBeVisible();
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
