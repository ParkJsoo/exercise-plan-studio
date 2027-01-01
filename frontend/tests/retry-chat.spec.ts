import { expect, test, type Page } from '@playwright/test';
import { blankMember, generatePlan, proposeAlternatives, type AlternativeRequest } from '../src/studio/model';
import { retryAdvice, retryAnswer, retryWarning, type RetryContext } from '../src/studio/retryAdvice';

const today='2027-01-04';
function example():RetryContext{
  const member={...blankMember(),age:43,minutes:20,daysPerWeek:2,equipment:['맨몸']};
  const plan=generatePlan(member,today,2);
  const request:AlternativeRequest={scope:'session',sessionId:plan.sessions[0].id,objective:'shorten_session',
    targetMinutes:5,reason:'비공개 변경 사유',goal:'비공개 요청 목표'};
  return {member,plan,request,options:[],spacingCount:0,needsConfirmation:false};
}

test('단축 시간 예시는 기존 비교에서 다른 조건을 유지하고 실제로 후보가 있을 때만 안내한다',()=>{
  const context=example();
  const {member,plan,request}=context;
  const saved=structuredClone(context);
  const guide=retryAdvice(context);
  expect(guide.reason).toContain('9분 42초');
  expect(guide.reason).toContain('목표 5분보다 4분 42초');
  expect(guide.adjust).toContain('목표만 10분');
  expect(proposeAlternatives(member,plan,{...request,targetMinutes:10}).length).toBeGreaterThan(0);
  expect(retryAnswer(guide,'그럼 몇 분으로 바꾸면 좋을까요?',['adjust','time']).lines).toEqual([guide.hints.time]);
  expect(retryAnswer(guide,'어디가 문제인가요?',['reason']).lines).toEqual([guide.hints.reason]);
  expect(retryAnswer(guide,'무엇부터 살펴볼까요?',['reason','adjust','schedule']).lines)
    .toEqual([guide.hints.reason,guide.hints.adjust]);
  expect(retryAnswer(guide,'그럼 일정은?',['time']).lines[0].label).toBe('다른 비교 기준');
  expect(JSON.stringify(guide)).not.toContain('비공개');
  expect(context).toEqual(saved);
  member.minutes=8;
  expect(retryAdvice(context).adjust).not.toContain('후보가 있어요');
  request.minAerobicMinutes=8;
  expect(retryAdvice(context).reason).toContain('현재 유산소 운동 7분보다');
  expect(retryAdvice(context).steps[0].target).toBe('#comparison-floor');
  request.minAerobicMinutes=6;
  expect(retryAdvice(context).reason).toContain('유지하려는 유산소 시간은 6분');
  for(const question of ['5분은 왜 안 돼요?','왜 5분은 안 돼요?','왜 5분으로 안 돼요?','세트를 유지할 수 있나요?'])
    expect(retryWarning(question),question).toBeUndefined();
  expect(retryWarning('무릎이 아픈데 왜 5분은 안 돼요?')).toBeTruthy();
  expect(retryWarning('그대로 적용해 줘')).toBeTruthy();
  expect(retryWarning('무릎이 아픈데 해도 돼?')).toBeTruthy();
});

test('교체 목적, 추가할 시간과 진행 확인, 간격 조정 가능 여부를 구분한다',()=>{
  const context=example();
  const exercise=context.plan.sessions[0].exercises[0];
  exercise.purpose='';
  const guide=(patch:Partial<AlternativeRequest>)=>retryAdvice({...context,request:{...context.request,...patch}});
  const swap=guide({scope:'exercise',objective:'replace_exercise',exerciseId:exercise.id});
  expect(swap.reason).toContain('목적이 비어');
  expect(swap.steps[0].target).toBe('#comparison-purpose');
  const extend={objective:'extend_aerobic',maxAddedAerobicMinutes:1,targetMinutes:20} as const;
  expect(guide(extend).reason).toContain('30초를 더할 여유가 없어요');
  context.needsConfirmation=true;
  expect(guide(extend).steps[0].target).toBe('.initial-comparison');
  context.spacingCount=2;
  const week=guide({scope:'week',objective:'reschedule_week',week:0});
  expect(week.reason).toContain('간격을 바꾸면 2개');
  expect(week.steps[0].target).toBe('#comparison-spacing');
  expect(retryAnswer(week,'일정은?').lines).toEqual([week.hints.schedule]);
});

test('첫 운동일을 비워도 해결되지 않는 주는 가능 요일이나 비교 기준부터 확인한다',()=>{
  const context=example();
  const request:AlternativeRequest={scope:'week',objective:'redistribute_week',week:0,reason:'일정',goal:'분량 유지'};
  const missing=retryAdvice({...context,request});
  expect(retryAnswer(missing,'일정은?').lines[0].text).toContain('회원 정보');
  const blocked={...request,objective:'reschedule_week',targetFirstDate:today} as const;
  expect(retryAdvice({...context,request:blocked}).adjust).toContain('첫 운동일을 비워');
  context.member.availableWeekdays=[1,4];
  for(const objective of ['redistribute_week','reschedule_week'] as const){
    const guide=retryAdvice({...context,request:{...request,objective}});
    expect(guide.reason).toContain('가능한 요일을 이미 모두 사용');
    expect(guide.adjust).not.toContain('첫 운동일');
    expect(guide.steps.map(s=>s.target)).not.toContain('#comparison-date');
    expect(retryAnswer(guide,'비교 기준은?').lines[0].text).toBe(guide.adjust);
  }
});

async function open(page:Page){
  const click=(name:string)=>page.getByRole('button',{name,exact:true}).click();
  const field=(name:string)=>page.getByLabel(name,{exact:true});
  await page.clock.setFixedTime(new Date(today+'T02:00:00Z'));
  await page.goto('/?studio=1');
  await click('새 운동계획 만들기');
  await field('실제 나이').fill('43');
  for(const item of ['2회','20분','출퇴근 걷기','운동 처음','집','맨몸','기본 정보와 운동 여건 확인','현재 불편한 증상 없음 확인','운동 제한 없음 확인'])await click(item);
  if(await page.getByRole('button',{name:'계획 준비',exact:true}).isVisible())await click('계획 준비');
  await field('계획 기간 (주)').fill('1');
  await click('운동계획 초안 만들기');
  await page.locator('.plan-reasons summary').first().click();
  await field('운동계획 질문').fill('오늘은 5분밖에 없어요');
  await click('묻기');
  await click('대안 비교 열기');
  await click('후보가 없는 이유와 조정 방법 묻기');
  const chat=page.locator('.retry-chat');
  const log=chat.getByRole('log');
  const input=field('다시 비교 질문');
  const send=async(q:string)=>{await input.fill(q);await click('비교 질문 보내기');};
  return {click,field,chat,log,input,send,target:field('단축 후 목표 시간 (분 이하)')};
}

test('후보가 없을 때와 원하는 방식이 없을 때 조건으로 이동만 하고 직접 고친 뒤에만 다시 비교한다',async({page})=>{
  const {click,field,log,send,target}=await open(page);
  await expect(log).toContainText('목표 5분보다');
  await send('그럼 몇 분으로 바꾸면 좋을까요?');
  await expect(log.locator(':scope > div').last()).toContainText('목표만 10분');
  await click('목표 시간 확인');
  await expect(target).toBeFocused();
  await expect(target).toHaveValue('5');
  await target.fill('15');
  await click('대안 찾기');
  await expect(log).toHaveCount(0);
  await click('원하는 대안이 없나요?');
  await expect(log).not.toContainText('목표 5분');
  await click('운동량은?');
  const reply=log.locator(':scope > div').last();
  await expect(reply).toContainText('세트 수를 유지한 후보는 1개');
  await expect(reply).toContainText('유산소 시간을 유지한 후보는 0개');
  await expect(reply).toContainText('유산소 시간을 그대로 두고 줄인 예상 시간은 15분 42초');
  await click('유지할 분량 확인');
  await expect(field('단축할 때 유지할 분량')).toBeFocused();
  await expect(field('단축할 때 유지할 분량')).toHaveValue('');
  await expect(page.getByLabel(/^\d+번 걷기 시간 \(분\)$/)).toHaveValue('7');
  await click('차이와 장단점 묻기');
  await expect(log).toHaveCount(0);
  await expect(field('대안 비교 질문')).toBeVisible();
});

test('현재 질문만 보내고 실패와 취소 시 입력을 보존하며 조건 변경 뒤 늦은 답을 버린다',async({page})=>{
  const sent:string[]=[];
  let release!:()=>void;
  const delay=new Promise<void>(resolve=>release=resolve);
  await page.route('**/consultation/retry-topics',async route=>{
    sent.push(route.request().postData()!);
    const json=sent.length===1?{topics:['reason'],model:'mock',text:'미검증 답안'}:{topics:['adjust'],model:'mock'};
    if(sent.length>2)await delay;
    await route.fulfill({json}).catch(()=>{});
  });
  const {click,chat,log,input,send,target}=await open(page);
  await chat.getByRole('checkbox').check();
  await send('무릎이 아픈데 해도 돼?');
  await expect(chat.getByRole('status')).toContainText('전문가');
  await send('5분은 왜 안 돼요?');
  await expect(input).toHaveValue('');
  await send('세트는?');
  await expect(input).toHaveValue('');
  expect(sent).toEqual([]);
  const q='어디부터 손보면 될까요?';
  await send(q);
  await expect(log).toContainText('AI 응답 없음');
  await expect(log).not.toContainText('미검증 답안');
  await expect(input).toHaveValue(q);
  await click('비교 질문 보내기');
  await expect(log).toContainText('로컬 AI · 비교표 대조');
  await send(q);
  await expect.poll(()=>sent.length).toBe(3);
  await click('질문 취소');
  await expect(input).toHaveValue(q);
  await click('비교 질문 보내기');
  await expect.poll(()=>sent.length).toBe(4);
  await target.fill('15');
  release();
  await click('원하는 대안이 없나요?');
  await expect(log).not.toContainText(q);
  await expect(chat.getByRole('checkbox')).not.toBeChecked();
  expect(sent).toEqual([q,q,q,q]);
});
