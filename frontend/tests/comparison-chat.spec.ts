import { checkQuestionRecovery } from './chatComposer';
import { expect, test, type Page } from '@playwright/test';
import { comparisonAnswer, comparisonFacts, comparisonWarning } from '../src/studio/comparisonAnswers';
import { blankMember, generatePlan, proposeAlternatives, type AlternativeRequest } from '../src/studio/model';
import { openAlternatives } from './planTools';

const today='2027-01-04';
function example(){
  const member={...blankMember(),age:43,minutes:20,daysPerWeek:2,equipment:['맨몸']};
  const plan=generatePlan(member,today,2);
  const session=plan.sessions[0];
  function facts(request:Pick<AlternativeRequest,'scope'|'objective'> & Partial<AlternativeRequest>){
    const [option]=proposeAlternatives(member,plan,{sessionId:session.id,reason:'비공개 변경 사유',goal:'비공개 요청 목표',...request});
    expect(option).toBeDefined();
    return comparisonFacts(plan,option,member);
  }
  return {plan,member,session,facts};
}

test('단축안의 절약 시간과 줄어드는 분량, 기존 계획과 주간 합계를 구분한다',()=>{
  const {plan,facts}=example();
  const before=structuredClone(plan);
  const f=facts({scope:'session',objective:'shorten_session',targetMinutes:15,keepVolume:'sets'});
  expect(f.difference).toContain('19분 54초 → 15분');
  expect(f.dose).toContain('걷기 7분 → 2분 6초');
  expect(f.week).toContain('39분 48초 → 34분 54초');
  expect(f.benefit).toContain('4분 54초');
  expect(f.cost).toContain('4분 54초');
  expect(f.original).toContain('4분 54초 더');
  expect(comparisonAnswer(f,'장단점은?').lines.map(l=>l.text)).toEqual([f.benefit,f.cost]);
  for(const q of ['원래 계획의 장단점은?','현재 계획의 단점은?','원래 안의 장점은?','기존 계획의 장단점은?'])
    expect(comparisonAnswer(f,q,['benefit','cost']).lines.map(l=>l.text),q).toEqual([f.original]);
  for(const q of ['기존 계획의 가장 큰 장점은?', '기존 계획을 그대로 유지하면 장단점은?', '그대로 하는 편은?', '그대로 했을 때의 장단점은?'])
    expect(comparisonAnswer(f,q,['original']).lines.map(l=>l.text),q).toEqual([f.original]);
  expect(comparisonAnswer(f,'기존 계획보다 좋은 점은?',['original']).lines[0].text).toBe(f.benefit);
  expect(comparisonAnswer(f,'원안과 대안의 장단점은?').lines.map(l=>l.text)).toEqual([f.benefit,f.cost,f.original]);
  expect(comparisonAnswer(f,'그럼 단점은?',[],'original').lines[0].text).toBe(f.original);
  expect(comparisonAnswer(f,'그럼 반대로?',[],'benefit').lines[0].text).toEqual(f.cost);
  expect(comparisonAnswer(f,'감수할 건?',[]).lines[0].text).toEqual(f.cost);
  expect(comparisonAnswer(f,'뭘 내줘야 하나요?',['cost']).lines[0].text).toEqual(f.cost);
  expect(comparisonAnswer(f,'장단점은?',['cost','original']).lines.map(l=>l.text)).toEqual([f.cost,f.benefit]);
  expect(JSON.stringify(f)).not.toContain('비공개');
  expect(plan).toEqual(before);
});

test('교체 운동의 빈 분량은 0으로 설명하지 않고 일정과 유산소 추가는 실제 변경량을 사용한다',()=>{
  const {session,member,facts}=example();
  member.equipment.push('의자');
  const squat=session.exercises.find(e=>e.cardId==='squat')!;
  const swap=facts({scope:'exercise',objective:'replace_exercise',exerciseId:squat.id,targetEquipment:'의자'});
  expect(swap.difference).toContain('맨몸 스쿼트 → 의자');
  expect(swap.time).toContain('계산 대기');
  expect(swap.dose).not.toContain('→ 0세트');
  expect(swap.cost).toContain('휴식');
  const weekly=facts({scope:'week',objective:'reschedule_week',week:0});
  expect(weekly.difference).toContain(today+' → ');
  expect(weekly.week).toContain('유지');
  expect(weekly.cost).toContain('앞뒤 회차');
  member.minutes=25;
  const extend=facts({scope:'session',objective:'extend_aerobic',targetMinutes:25,maxAddedAerobicMinutes:2});
  expect(extend.dose).toContain('7분 → 9분');
  expect(extend.benefit).toContain('2분');
  expect(extend.cost).toContain('2분');
});

test('대화에서는 변경, 승인, 민감 정보와 다른 후보 지시를 받지 않는다',()=>{
  for(const q of ['2번은 시간이 얼마나 줄어?','대안 2의 단점은?','2안의 장점은?','2주차 시간은?','무릎 통증 주의할 점은?',
      '걷기를 바꿔 줘','그냥 적용해','확정해 줘','다른 대안은?','회원번호 알려줘','무릎이 아파도 해도 돼?'])
    expect(comparisonWarning(q),q).toBeTruthy();
  for(const q of ['주의할 점은?','장단점은?','주간 합계는?','유지되는 건?','원래대로 하면?','그럼 단점은?'])
    expect(comparisonWarning(q),q).toBeUndefined();
});

async function open(page:Page){
  const click=(name:string)=>page.getByRole('button',{name,exact:true}).click();
  const field=(name:string)=>page.getByLabel(name,{exact:true});
  await page.goto('/?view=tools');
  await click('새 운동계획 만들기');
  await field('실제 나이').fill('43');
  await field('주당 가능 횟수').fill('2');
  await field('회당 가능 시간 (분)').fill('45');
  if(await page.getByRole('button',{name:'계획 준비',exact:true}).isVisible())await click('계획 준비');
  await field('계획 시작일').fill(today);
  await field('계획 기간 (주)').fill('1');
  await click('운동계획 초안 만들기');
  await openAlternatives(page);
  await click('세션 대안');
  await field('바꾸려는 이유').fill('합성 비공개 변경 사유');
  await field('단축 후 목표 시간 (분 이하)').fill('30');
  await click('대안 찾기');
  const cards=page.locator('.alternative-card');
  const toggle=(i:number)=>cards.nth(i).getByRole('button',{name:'차이와 장단점 묻기'}).click();
  await toggle(0);
  const chat=page.locator('.comparison-chat .reason-body');
  const log=chat.getByRole('log');
  const input=field('대안 비교 질문');
  const send=async(text:string)=>{await input.fill(text);await click('비교 질문 보내기');};
  return {click,field,cards,toggle,chat,log,input,send};
}

test('후보마다 독립된 대화에서 질문만 보내고 조건 수정, 취소와 오류 뒤 이전 답을 버린다',async({page})=>{
  const sent:string[]=[];
  const path='**/consultation/comparison-topics';
  let mode='delay';
  let release!:()=>void;
  const delay=new Promise<void>(resolve=>release=resolve);
  await page.route(path,async route=>{
    sent.push(route.request().postData()!);
    if(mode==='delay')await delay;
    const json=mode==='bad'?{topics:['cost'],model:'mock',text:'부적절한 응답'}:{topics:['cost'],model:'mock'};
    await route.fulfill({json}).catch(()=>{});
  });
  const {click,field,toggle,chat,log,input,send}=await open(page);
  await click('장단점은?');
  await expect(log).toContainText('단점과 확인할 점');
  await expect(log).not.toContainText('비공개');
  await chat.getByRole('checkbox').check();
  await send('무릎이 아픈데 해도 돼?');
  await expect(chat.getByRole('status')).toContainText('전문가');
  await send('세트는 어떻게 달라져?');
  await expect(log).toContainText('운동량');
  await send('20분이면 어떤 차이야?');
  await expect(input).toHaveValue('');
  expect(sent).toEqual([]);
  await send('무엇을 감수하나요?');
  await expect.poll(()=>sent.length).toBe(1);
  await click('질문 취소');
  await expect(input).toHaveValue('무엇을 감수하나요?');
  await click('비교 질문 보내기');
  await expect.poll(()=>sent.length).toBe(2);
  await toggle(1);
  release();
  await expect(log).not.toContainText('감수');
  await expect(log).not.toContainText('단점과 확인할 점');
  await expect(chat.getByRole('checkbox')).not.toBeChecked();
  mode='bad';
  await chat.getByRole('checkbox').check();
  await send('장단점은?');
  await expect(log).toContainText('AI 응답 없음');
  await expect(log).not.toContainText('부적절한 응답');
  await expect(input).toHaveValue('장단점은?');
  mode='ok';
  await send('무엇을 감수하나요?');
  await expect(log).toContainText('로컬 AI · 비교표 대조');
  await expect(log.locator(':scope > div').last()).toContainText('단점과 확인할 점');
  expect(sent).toEqual(['무엇을 감수하나요?','무엇을 감수하나요?','장단점은?','무엇을 감수하나요?']);
  await field('단축 후 목표 시간 (분 이하)').fill('29');
  await expect(chat).toHaveCount(0);
  await toggle(0);
  await expect(log).not.toContainText('감수');
  await click('원래대로 하면?');
  await expect(log).toContainText('기존 계획을 유지하면');
  await click('비교 대화 지우기');
  await expect(log).not.toContainText('기존 계획을 유지하면');
  await page.locator('.alternative-panel').getByRole('button',{name:'닫기',exact:true}).click();
  await expect(page.locator('.alternative-undo')).toHaveCount(0);
});

test('공백과 긴 질문을 잘라 보내지 않고 입력칸에서 바로 수정한다',async({page})=>{
  const {chat,input}=await open(page);
  await checkQuestionRecovery(chat,input,'비교 질문 보내기');
});
