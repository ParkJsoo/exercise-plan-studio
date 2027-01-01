import { expect, test, type Page } from '@playwright/test';
import { stock } from '../src/studio/inventory';
import { blankMember, generatePlan, makeExercise, proposeAlternatives, type AlternativeRequest } from '../src/studio/model';
import { priorityFacts, priorityAnswer, priorityWarning } from '../src/studio/priorityAnswers';

const both='세트와 유산소 둘 다 유지';
const confirm='이 조건으로 다시 비교';
const today='2027-01-04';
function example(){
  const member={...blankMember(),age:43,minutes:20,daysPerWeek:2,equipment:['맨몸']};
  const plan=generatePlan(member,today,2);
  const session=plan.sessions[0];
  const find=(change:Partial<AlternativeRequest>={})=>proposeAlternatives(member,plan,{
    scope:'session',objective:'shorten_session',sessionId:session.id,reason:'비공개 이유',goal:'비공개 희망',...change});
  const options=find({targetMinutes:17});
  expect(options).toHaveLength(2);
  return {member,plan,session,options,find};
}

test('세트·유산소·소요 시간의 실제 차이로 선택하고 순서와 공동 우선 조건을 보존한다',()=>{
  const {member,plan,options}=example();
  const saved=structuredClone({member,plan,options});
  const facts=priorityFacts(plan,options,member);
  expect(priorityAnswer(facts,'세트 수 우선',['aerobic']).matches).toEqual([0]);
  const second=priorityAnswer(facts,'유산소 시간 우선');
  expect(second.matches).toEqual([1]);
  expect(second.lines[0].text).toContain('2분 54초');
  expect(second.lines.at(-1)?.text).toContain('저항운동 3세트');
  expect(priorityAnswer(facts,'왜요?',['sets'],second.focus).matches).toEqual([1]);
  expect(priorityAnswer(facts,'가장 짧은 회차').matches).toEqual([1]);
  expect(priorityAnswer(facts,'최단 시간 필수').confirmed?.[0].must).toBe('회차 15분 42초 이내');
  expect(priorityAnswer(facts,'세트와 유산소 둘 다 우선').matches).toEqual([]);
  expect(priorityAnswer(facts,'유산소와 전체 시간 우선').matches).toEqual([1]);
  expect(priorityAnswer(facts,'금방 마치는 쪽은?',['shortest']).matches).toEqual([1]);
  const reversed=priorityFacts(plan,[...options].reverse(),member);
  expect(priorityAnswer(reversed,'유산소를 많이 남기고 싶어').matches).toEqual([0]);
  expect(JSON.stringify(facts)).not.toContain('비공개');
  expect({member,plan,options}).toEqual(saved);
});

test('부정·정정·보류·다른 기준을 임의로 해석하지 않고 동점에서 번호를 임의로 고르지 않는다',()=>{
  const {member,plan,options}=example();
  const facts=priorityFacts(plan,options,member);
  for(const q of ['세트 말고 유산소','세트를 줄이고 싶어요','세트가 아니라 유산소','뭐가 좋아요?','강도가 낮은 운동','유산소 시간이 가장 짧은 것',
    '세트를 가장 많이 줄인 대안은?','유산소 시간이 제일 짧은 후보','유산소 없이','세트는 안 중요해','세트 수가 우선은 아냐',
    '여섯 세트 이상을 유지해야 해요','여섯 세트를 남길래','가장 긴 회차',
    '세트 수는 적을수록 좋아','유산소 시간이 적을수록 좋아','세트가 가장 적어야 해요','세트는 여섯 개로'])
    expect(priorityAnswer(facts,q,['sets']).matches,q).toEqual([]);
  for(const q of ['무릎이 아픈데 가능해요?','2번으로 적용해 줘','월요일은 어때요?','이름은 김철수','10분 이내'])
    expect(priorityWarning(q),q).toBeTruthy();
  const tie=priorityFacts(plan,[options[0],options[0]],member);
  expect(priorityAnswer(tie,'세트 수 우선').matches).toEqual([0,1]);
  options[1].plan.sessions[0].exercises.find(e=>e.cardId==='walk')!.minutes=null;
  expect(priorityAnswer(priorityFacts(plan,options,member),'세트 수 우선').matches).toEqual([]);
});

test('유지 필수와 가능한 한 많이 남기기를 구분한다',()=>{
  const {member,plan,find}=example();
  const facts=priorityFacts(plan,find({targetMinutes:17,minAerobicMinutes:5}),member);
  expect(facts.rows.map(row=>row.score.sets)).toEqual([3,5]);
  for(const q of ['최대한 세트를 남기고 싶어요','세트 수를 최대한 유지하고 싶어','세트를 최대한 많이 유지하고 싶어','세트는 가능한 한 유지'])
    expect(priorityAnswer(facts,q).matches,q).toEqual([1]);
  for(const q of ['세트 수를 그대로 유지하는 후보는?','세트 수 유지가 필수야','세트 수는 최대한 유지하되 전부 유지가 필수야']){
    const answer=priorityAnswer(facts,q,['sets']);
    expect(answer.matches,q).toEqual([]);
    expect(answer.lines[0].text).toContain('맞는 후보가 없어요');
    expect(priorityAnswer(facts,'왜요?',[],answer.focus).matches).toEqual([]);
  }
  expect(priorityAnswer(facts,'유산소 시간은 그대로 유지해야 해요').matches).toEqual([0]);
});

test('주간 날짜 이동은 절댓값의 합으로 계산하고 교체는 미확인 실행량으로 순위를 정하지 않는다',()=>{
  const {member,plan,session,find}=example();
  member.availableWeekdays=[1,2,3,4,5,6,7];
  const week=find({scope:'week',objective:'reschedule_week',week:0});
  expect(week.length).toBeGreaterThan(1);
  const schedules=priorityFacts(plan,week,member);
  expect(priorityAnswer(schedules,'이동 일수 합 최소').matches).toEqual([0]);
  expect(priorityAnswer(schedules,'옮길 회차 수 최소').matches).toHaveLength(week.length);
  for(const q of ['이동 일수가 제일 긴 후보','이동 일수가 가장 많은 것','회차 수를 많이 옮기고 싶어요'])
    expect(priorityAnswer(schedules,q,['distance']).matches,q).toEqual([]);
  expect(schedules.rows[0].text).toContain('합계 2일');
  expect(priorityAnswer(schedules,'이동 일수 합 최소 필수').confirmed).toEqual([{key:'distance',required:-2,must:'날짜 이동 합계 2일 이내'}]);
  expect(priorityAnswer(schedules,'이동 일수 합 최소').confirmed).toBeUndefined();
  expect(priorityAnswer(schedules,'이동 일수 합 최소 필수 취소').matches).toEqual([]);
  expect(priorityAnswer(schedules,'이동 회차 수 최소 필수').confirmed?.[0].required).toBe(-2);
  const tradeOff={...schedules,rows:[
    {text:'한 회차 · 4일 이동',score:{moves:-1,distance:-4}},
    {text:'두 회차 · 2일 이동',score:{moves:-2,distance:-2}},
  ]};
  const dates=priorityAnswer(tradeOff,'옮길 회차 수와 이동 일수 합 최소');
  const distance=dates.followUp!.respond('이동 일수 필수');
  expect(distance.followUp!.respond('이동 회차 수 양보 가능').followUp!.respond(confirm).matches).toEqual([1]);
  member.equipment.push('의자','덤벨');
  const exerciseId=session.exercises.find(e=>e.cardId==='squat')!.id;
  const swaps=find({scope:'exercise',objective:'replace_exercise',exerciseId});
  expect(swaps.length).toBeGreaterThan(1);
  const gear=priorityFacts(plan,swaps,member);
  expect(gear.prompts).toContain('의자 우선');
  expect(priorityAnswer(gear,'의자 우선',['bodyweight']).matches).toEqual([0]);
  expect(priorityAnswer(gear,'덤벨 우선').matches).toEqual([1]);
  expect(priorityAnswer(gear,'같은 장비 우선').matches).toEqual([]);
  expect(priorityAnswer(gear,'맨몸 운동 우선').lines[0].text).toContain('맞는 후보가 없어요');
  expect(priorityAnswer(gear,'가장 짧은 회차').matches).toEqual([]);
  const chair=priorityAnswer(gear,'의자와 덤벨 둘 다 우선').followUp!.respond('의자 필수');
  expect(chair.followUp!.respond('덤벨 양보 가능').followUp!.respond(confirm).matches).toEqual([0]);
});

test('장비 이름이 겹쳐도 해당 교체 후보 하나로 이동한다',()=>{
  const {member,plan,find}=example();
  const e=makeExercise('machine-chest-press');
  plan.sessions=[{id:'one',date:plan.startDate,title:'집',exercises:[e]}];
  member.inventory={weekly:[],places:[{id:'home',name:'집',complete:true,items:[
    {...stock('의자'),count:1},{...stock('평밴드',{flatGrade:'A'}),count:1}]}]};
  const swaps=find({scope:'exercise',sessionId:'one',objective:'replace_exercise',exerciseId:e.id});
  const facts=priorityFacts(plan,swaps,member);
  expect(facts.prompts).toContain('평밴드 우선');
  expect(priorityAnswer(facts,'평밴드 우선').matches).toEqual([1]);
  expect(priorityAnswer(facts,'밴드 우선').matches).toEqual([]);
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
  await field('운동계획 질문').fill('오늘은 17분밖에 없어요');
  await click('묻기');
  await click('대안 비교 열기');
  await click('내 조건에 맞는 후보 묻기');
  const chat=page.locator('.priority-chat');
  const log=chat.getByRole('log');
  const input=field('우선순위 질문');
  const send=async(q:string)=>{await input.fill(q);await click('비교 질문 보내기');};
  return {click,field,chat,log,input,send,target:field('단축 후 목표 시간 (분 이하)')};
}

test('후보 이동은 적용하지 않으며 재비교나 조건 수정 뒤에는 이전 답을 사용하지 않는다',async({page})=>{
  const {click,field,chat,log,target}=await open(page);
  const walk=page.getByLabel(/^\d+번 걷기 시간 \(분\)$/);
  await click('세트 수 우선');
  await expect(log).toContainText('후보 1입니다');
  await click('후보 1 보기');
  await expect(page.locator('#choice-0')).toBeFocused();
  await click('유산소 시간 우선');
  await expect(chat.getByText('후보 1 보기')).toHaveCount(0);
  await click('후보 2 보기');
  await expect(page.locator('#choice-1')).toBeFocused();
  await expect(walk).toHaveValue('7');
  await expect(target).toHaveValue('17');
  await click('원하는 대안이 없나요?');
  await expect(log).toHaveCount(0);
  await click('내 조건에 맞는 후보 묻기');
  await expect(log).not.toContainText('후보 1입니다');
  await click('가장 짧은 회차');
  await expect(log).toContainText('15분 42초');
  await target.fill('15');
  await click('대안 찾기');
  await expect(page.locator('.alternative-card')).toHaveCount(1);
  await expect(chat).toHaveCount(0);
  await expect(field('단축할 때 유지할 분량')).toHaveValue('');
});

test('현재 질문만 보내고 위조된 후보·취소·늦은 응답을 차단한다',async({page})=>{
  const sent:string[]=[];
  let release!:()=>void;
  const gate=new Promise<void>(resolve=>release=resolve);
  await page.route('**/consultation/priority-topics',async route=>{
    sent.push(route.request().postData()!);
    const json=sent.length===1?{model:'mock',topics:['sets'],text:'후보 조작'}:{model:'mock',topics:['shortest']};
    if(sent.length>2)await gate;
    await route.fulfill({json}).catch(()=>{});
  });
  const {chat,log,click,input,send,target}=await open(page);
  await chat.getByRole('checkbox').check();
  await send('무릎이 아픈데 해도 돼?');
  await expect(chat.getByRole('status')).toContainText('전문가');
  await send('2번으로 적용해 줘');
  await send('세트 수가 중요해요');
  expect(sent).toEqual([]);
  const q='금방 마치는 쪽은?';
  await send(q);
  await expect(log).toContainText('AI 응답 없음');
  await expect(log).not.toContainText('후보 조작');
  await expect(input).toHaveValue(q);
  await click('비교 질문 보내기');
  await expect(chat.getByText('후보 2 보기')).toBeVisible();
  await send(q);
  await expect.poll(()=>sent.length).toBe(3);
  await click('질문 취소');
  await expect(input).toHaveValue(q);
  await click('비교 질문 보내기');
  await expect.poll(()=>sent.length).toBe(4);
  await target.fill('18');
  release();
  await click('내 조건에 맞는 후보 묻기');
  await expect(log).not.toContainText(q);
  await expect(chat.getByRole('checkbox')).not.toBeChecked();
  expect(sent).toEqual([q,q,q,q]);
});

test('충돌한 기준은 명시적으로 확인한 뒤에만 다시 비교하고, 기존 분량을 필수 기준으로 삼는다',()=>{
  const {plan,options,member,find}=example();
  const facts=priorityFacts(plan,options,member);
  const start=priorityAnswer(facts,both);
  expect(start.matches).toEqual([]);
  expect(start.lines[1].text).toContain('기존 6세트 유지');
  expect(start.lines[1].text).toContain('기존 유산소 7분 유지');
  const ask=start.followUp!.respond('유산소는 필수야');
  expect(ask.matches).toEqual([]);
  for(const q of ['네','양보할 수 없어요','세트는 양보 안 해요','세트 양보 가능？','세트만 필수','세트 양보? 아니요','세트는 양보하지만 유산소도 줄여',confirm]){
    const unclear=ask.followUp!.respond(q);
    expect(unclear.matches,q).toEqual([]);
    expect(unclear.followUp?.prompts,q).toEqual(ask.followUp!.prompts);
  }
  const check=ask.followUp!.respond('세트는 양보할게요');
  expect(check.matches).toEqual([]);
  for(const q of ['이 조건으로 다시 비교?', '아니요, 세트도 필수로 정정', '세트는 양보할 수 없어요']){
    const unclear=check.followUp!.respond(q);
    expect(unclear.followUp?.prompts,q).toEqual(start.followUp?.prompts);
    expect(unclear.followUp!.respond(confirm).matches).toEqual([]);
  }
  const reverse=priorityAnswer(facts,'유산소 시간이 가장 짧은 회차 우선',['shortest']);
  expect(reverse.matches).toEqual([]);
  expect(reverse.followUp).toBeUndefined();
  const viaAI=priorityAnswer(facts,'웨이트 분량도 챙기고 심폐 운동도 많이 남겨두고 싶어요',['sets','aerobic']);
  expect(viaAI.followUp?.prompts).toEqual(start.followUp?.prompts);
  expect(check.followUp!.respond('필수 조건 다시 선택').followUp?.prompts).toEqual(start.followUp?.prompts);
  const result=check.followUp!.respond(confirm);
  expect(result.matches).toEqual([1]);
  expect(result.lines[2].text).toContain('저항운동 3세트 감소');
  expect(result.followUp).toBeUndefined();
  const neither=start.followUp!.respond('둘 다 필수').followUp!.respond(confirm);
  expect(neither.matches).toEqual([]);
  expect(neither.lines[0].text).toContain('필수 조건을 모두 지키는 후보가 없어요');
  const limited=priorityFacts(plan,find({targetMinutes:17,minAerobicMinutes:5}),member);
  const required=priorityAnswer(limited,'세트와 유산소 둘 다 우선').followUp!.respond('세트 수 필수');
  expect(required.followUp!.respond('유산소 시간 양보 가능').followUp!.respond(confirm).matches).toEqual([]);
  const short=priorityAnswer(facts,'세트 수 유지와 가장 짧은 회차').followUp!.respond('최단 시간 필수');
  expect(short.followUp!.respond('세트 수 양보 가능').followUp!.respond(confirm).matches).toEqual([1]);
});

test('필수 후보 안에서만 선호를 비교하며 복수의 선호 사이에 임의로 가중치를 두지 않는다',()=>{
  const {plan,member,options}=example();
  const facts=priorityFacts(plan,options,member);
  facts.rows.push(...[[-17,5],[-16,5],[-16,5]].map(([shortest,aerobic])=>({
    text:'합성 후보',score:{sets:6,shortest,aerobic},
  })));
  const start=priorityAnswer(facts,'세트와 유산소와 최단 시간 우선');
  const required=start.followUp!.respond('세트 수 필수');
  const second=required.followUp!.respond('유산소 시간 양보 가능');
  const summary=second.followUp!.respond('최단 시간 양보 가능');
  expect(summary.followUp!.respond(confirm).matches).toEqual([3,4]);
  facts.rows.push({text:'합성 후보',score:{sets:6,shortest:-17,aerobic:6}});
  const check=priorityAnswer(facts,'세트와 유산소와 최단 시간 우선').followUp!.respond('세트 수 필수')
    .followUp!.respond('유산소 시간 양보 가능').followUp!.respond('최단 시간 양보 가능');
  expect(check.followUp!.respond(confirm).matches).toEqual([3,4,5]);
});

test('조건 확인은 로컬 대화에서만 진행하고 취소·다시 선택·조건 변경 시 이전 선택을 쓰지 않는다',async({page})=>{
  const sent:string[]=[];
  await page.route('**/consultation/priority-topics',async route=>{
    sent.push(route.request().postData()!);
    if(sent.length===1)return route.abort();
    await route.fulfill({json:{model:'mock',topics:['shortest']}});
  });
  const {chat,log,click,input,send,target}=await open(page);
  const group=chat.getByRole('group',{name:'충돌 조건 확인'});
  const link=chat.getByRole('group',{name:'해당 후보로 이동'});
  const q='근력운동과 유산소 둘 다 중요해요';
  await chat.getByRole('checkbox').check();
  await send(q);
  await expect(chat.getByRole('status')).toContainText('다시 보내');
  await expect(input).toHaveValue(q);
  await click('비교 질문 보내기');
  await expect(group).toBeVisible();
  await expect(log).toContainText('조건이 충돌');
  await send('유산소는 필수야');
  await send('무릎이 아파요');
  await expect(chat.getByRole('status')).toContainText('전문가');
  await send('세트는 양보 안 해요');
  await expect(group).toContainText('세트 수 양보 가능');
  await click('세트 수 양보 가능');
  await expect(link).toHaveCount(0);
  await send('세트는 5세트 미만 안 돼요');
  await expect(log).not.toContainText('5세트 미만');
  await expect(group).not.toContainText(confirm);
  await input.fill('');
  await click('유산소 시간 필수');
  await click('필수 조건 다시 선택');
  await click('둘 다 필수');
  await click(confirm);
  await expect(link).toHaveCount(0);
  await expect(log).toContainText('필수 조건을 모두 지키는 후보가 없어요');
  await click('필수 조건 다시 묻기');await click(both);await click('조정 취소');
  await expect(group).toHaveCount(0);
  await click(both);await click('유산소 시간 필수');await click('세트 수 양보 가능');
  await click(confirm);
  await expect(link.getByRole('button',{name:/보기$/})).toHaveCount(1);
  await click('후보 2 보기');
  await expect(page.locator('#choice-1')).toBeFocused();
  await expect(target).toHaveValue('17');
  await click(both);await click('세트 수 필수');await click('유산소 시간도 필수');
  await expect(link).toHaveCount(0);
  await target.fill('18');
  await click('내 조건에 맞는 후보 묻기');
  await expect(group).toHaveCount(0);
  await expect(log).not.toContainText('필수');
  expect(sent).toEqual([q,q]);
});

test('필수 조건을 유지한 새 검색은 직접 지정한 목표·최소량을 보호하고 전체 후보로 복귀한다',async({page})=>{
  const {click,field,chat,send,target}=await open(page);
  const cards=page.locator('.alternative-card');
  const floor=field('유지할 유산소 시간 (분 이상, 선택)');
  await click(both);await click('둘 다 필수');await click(confirm);
  await expect(chat).toContainText('19분 54초');
  await expect(chat.getByRole('button',{name:/분으로 다시 찾기/})).toHaveCount(0);
  await target.fill('5');await click('대안 찾기');
  await click('후보가 없는 이유와 조정 방법 묻기');
  await click('10분으로 다시 찾기');
  await expect(target).toHaveValue('10');
  await target.fill('17');
  await field('유지할 목표').fill('합성 직접 입력 목표');
  await floor.fill('5');
  await click('대안 찾기');
  await click('내 조건에 맞는 후보 묻기');
  await click(both);await click('세트 수 필수');await click('유산소 시간 양보 가능');await click(confirm);
  await expect(chat).toContainText('목표만 18분');
  await expect(target).toHaveValue('17');
  await send('그럼 몇 분으로 바꾸면 좋을까요?');
  await click('18분으로 다시 찾기');
  await expect(page.locator('.alternative-results')).toBeFocused();
  await expect(target).toHaveValue('18');
  await expect(floor).toHaveValue('5');
  await expect(field('유지할 목표')).toHaveValue('합성 직접 입력 목표');
  await expect(cards).toHaveCount(1);
  await expect(cards).toContainText('저항운동 세트 유지');
  await click('차이와 장단점 묻기');
  const response=cards.getByRole('log').locator(':scope > div').last();
  await click('필수 조건은 지켰나요?');
  await expect(response).toContainText('기존 6세트 유지');
  await expect(response).toContainText('유산소 최소 5분 충족');
  await click('무엇을 양보했나요?');
  await expect(response).toContainText('검색 목표 17분 → 18분');
  await expect(response).toContainText('선호한 조건과 1분 54초 차이');
  await expect(response).not.toContainText('합성 직접 입력 목표');
  await expect(page.getByLabel(/^\d+번 걷기 시간 \(분\)$/)).toHaveValue('7');
  await target.fill('17');await click('대안 찾기');
  await expect(cards).toHaveCount(0);
  await click('목표 시간 직접 수정');
  await expect(target).toBeFocused();
  await expect(target).toHaveValue('17');
  await target.fill('19');await click('대안 찾기');
  await expect(cards).toHaveCount(1);
  await click('유산소 최소 5분은 유지하고 대화 조건 해제');
  await expect(page.locator('.alternative-results')).toContainText('필수 조건 · 유산소 최소 5분 · 충족 후보만 표시');
  await expect(cards).toHaveCount(2);
  await expect(target).toHaveValue('19');
  await expect(page.getByRole('group',{name:'검색에 유지하는 필수 조건'})).toHaveCount(0);
});

test('대화에서 후보 선택은 명시적 확인 후에만 적용하고 취소와 이전 결과 폐기를 구분한다',async({page})=>{
  const {chat,send,click,input,target}=await open(page);
  const walk=page.getByLabel(/^\d+번 걷기 시간 \(분\)$/);
  const modal=page.getByRole('dialog',{name:/후보 .* 적용 전 확인/});
  const sent:string[]=[];
  await page.route('**/consultation/priority-topics',async route=>{
    sent.push(route.request().postData()!);
    await route.fulfill({json:{model:'mock',topics:['sets']}});
  });
  await chat.getByRole('checkbox').check();
  for(const q of ['후보 2 선택하지 마','후보 1 선택?','후보 9 선택','후보 2 선택하고 바로 확정해']){
    await send(q);await expect(modal).toHaveCount(0);
  }
  await send('후보 2 선택');
  await expect(modal).toContainText('후보 2 적용 전 확인');
  await expect(modal).toContainText('15분 42초');
  await expect(walk).toHaveValue('7');
  await page.keyboard.press('Escape');
  await expect(modal).toHaveCount(0);
  await expect(target).toHaveValue('17');
  await expect(input).toHaveValue('');
  await click('세트 수 우선');await click('후보 1 선택');
  await modal.getByRole('button',{name:'돌아가기'}).click();
  await expect(walk).toHaveValue('7');
  expect(sent).toEqual([]);
  const first=page.locator('.alternative-card').first();
  await first.getByRole('button',{name:'차이와 장단점 묻기'}).click();
  await click('이 대안 선택');
  await expect(modal).toContainText('4분 6초');
  await click('초안에 적용하고 재검토');
  await expect(modal).toHaveCount(0);
  await expect(walk).toHaveValue('4.1');
  await expect(page.locator('.alternative-results')).toHaveCount(0);
  await page.getByRole('button',{name:'다음 회차',exact:true}).click();
  await expect(page.getByText('초안에 적용한 변경',{exact:false})).toHaveCount(0);
  await click('변경 결과 묻기 · 추가 수정');
  const question=page.getByLabel('운동계획 질문');
  const log=page.getByRole('log',{name:'운동계획 설명'});
  await expect(question).toBeFocused();
  await click('적용 후 뭐가 달라졌어?');
  await expect(log).toContainText('7분 → 4분 6초');
  await click('양보한 점은?');
  await expect(log).toContainText('2분 54초');
  await click('주간 합계는?');
  await expect(log).toContainText('계획 1주차 합계');
  await question.fill('15분으로 줄여 줘');await click('묻기');await click('대안 비교 열기');
  await expect(target).toHaveValue('15');
  await expect(walk).toHaveValue('4.1');
  await page.locator('.alternative-panel').getByRole('button',{name:'닫기',exact:true}).click();
  await click('대안 적용 전으로 되돌리고 재검토');
  await expect(page.locator('.plan-reasons [role=log]')).toBeEmpty();
  await expect(page.getByText('초안에 적용한 변경',{exact:false})).toHaveCount(0);
  await expect(walk).toHaveValue('7');
});

test('주간 간격 조정에서 시작 회차가 그대로면 실제로 이동한 회차로 상담을 이어간다',async({page})=>{
  const {click,field}=await open(page);
  const panel=page.locator('.alternative-panel');
  await panel.getByRole('button',{name:'닫기',exact:true}).click();
  await page.getByText('회원 정보 확인·수정',{exact:true}).click();
  await page.getByText('운동 가능 요일 · 미지정',{exact:true}).click();
  for(const day of '월화수목금토일')await click(day+'요일 가능');
  await field('운동계획 질문').fill('주간 일정을 바꿔 줘');
  await click('묻기');await click('대안 비교 열기');
  await field('자동 대안 기준').selectOption('redistribute_week');
  await click('대안 찾기');
  const card=page.locator('.alternative-card').first();
  await card.getByRole('button',{name:'차이와 장단점 묻기'}).click();
  await click('이 대안 선택');
  await expect(page.getByRole('dialog')).toContainText('2027-01-07 → 2027-01-08');
  await click('초안에 적용하고 재검토');
  await click('변경 결과 묻기 · 추가 수정');
  await expect(field('운동계획 질문')).toBeFocused();
  await expect(page.locator('.plan-reasons .reason-body > p').first()).toContainText('2027-01-08');
  await field('운동계획 질문').fill('15분으로 줄여 줘');
  await click('묻기');await click('대안 비교 열기');
  await expect(panel.locator('.section-top').first()).toContainText('2027-01-08');
});

test('재검색 후 다시 단축할 때 선택한 필수 기준과 유산소 하한만 이어 쓴다',async({page})=>{
  const {click,field,target}=await open(page);
  const floor=field('유지할 유산소 시간 (분 이상, 선택)');
  await floor.fill('5');await click('대안 찾기');await click('내 조건에 맞는 후보 묻기');
  await click(both);await click('세트 수 필수');await click('유산소 시간 양보 가능');await click(confirm);
  await click('18분으로 다시 찾기');
  await click('차이와 장단점 묻기');await click('이 대안 선택');await click('초안에 적용하고 재검토');
  await click('변경 결과 묻기 · 추가 수정');await click('다시 쓸 조건은?');
  const log=page.getByRole('log',{name:'운동계획 설명'});
  await expect(log).toContainText('기존 6세트 유지 · 유산소 최소 5분');
  const ask=async(q='15분으로 줄여 줘')=>{await field('운동계획 질문').fill(q);await click('묻기');};
  const rules=page.getByRole('group',{name:/이번에도 꼭/});
  await ask('주간 일정을 바꿔 줘');
  await expect(rules).toHaveCount(0);await click('요청 취소');
  await ask();
  await expect(rules.getByRole('checkbox',{checked:true})).toHaveCount(2);
  await expect(rules).not.toContainText('7분');
  await click('선택한 조건으로 비교');
  await expect(target).toHaveValue('15');await expect(floor).toHaveValue('5');
  const results=page.locator('.alternative-results');
  await expect(results).toContainText('기존 6세트 유지 · 유산소 최소 5분 · 모두 지키는 후보가 없어요');
  await click('계획으로 복귀');
  await ask();await rules.getByLabel('유산소 최소 5분').uncheck();
  await click('선택한 조건으로 비교');
  await expect(floor).toHaveValue('');
  await expect(results).not.toContainText('유산소 최소 5분');
  await expect(page.locator('.alternative-card')).toHaveCount(1);
  await expect(page.locator('.alternative-card')).toContainText('6세트 유지');
  await click('계획으로 복귀');await ask();
  await rules.getByLabel('기존 6세트 유지').uncheck();
  await click('선택한 조건으로 비교');
  await expect(floor).toHaveValue('5');
  await expect(page.locator('.alternative-card').first()).toBeVisible();
  await expect(page.getByRole('group',{name:'검색에 유지하는 필수 조건'})).toHaveCount(0);
  await expect(results).toContainText('필수 조건 · 유산소 최소 5분 · 충족 후보만 표시');
  await click('계획으로 복귀');await ask();
  await rules.getByLabel('기존 6세트 유지').uncheck();
  await rules.getByLabel('유산소 최소 5분').uncheck();
  await click('이전 조건 없이 비교');await expect(floor).toHaveValue('');
  await click('계획으로 복귀');
  await page.getByLabel(/^\d+번 걷기 시간 \(분\)$/).fill('5');
  await expect(page.getByText('다시 쓸 조건은?')).toHaveCount(0);
});

test('재검색 없이 확인한 필수 조건은 적용 후에도 같은 회차에서만 다시 선택한다',async({page})=>{
  const {click,field}=await open(page);
  await click(both);await click('세트 수 필수');await click('유산소 시간 양보 가능');await click(confirm);
  await click('후보 1 선택');await click('초안에 적용하고 재검토');
  await click('변경 결과 묻기 · 추가 수정');
  await field('운동계획 질문').fill('15분으로 줄여 줘');await click('묻기');
  await expect(page.getByLabel('기존 6세트 유지',{exact:true})).toBeChecked();
  await click('선택한 조건으로 비교');
  await expect(page.locator('.alternative-card')).toHaveCount(1);
  await click('적용하고 계속 편집');await click('변경 결과 묻기 · 추가 수정');
  await click('다시 쓸 조건은?');
  await expect(page.getByRole('log',{name:'운동계획 설명'})).toContainText('기존 6세트 유지');
  await page.getByRole('button',{name:'다음 회차',exact:true}).click();
  await expect(page.getByText('다시 쓸 조건은?')).toHaveCount(0);
});

for(const cancel of [true,false])test('우선순위 확인 후 '+(cancel?'취소한 필수 조건은 적용 뒤 다시 쓰지 않는다':'보류 뒤 다시 고른 조건은 반복 비교에 남긴다'),async({page})=>{
  const {send,click,field,log}=await open(page);
  if(cancel){
    for(const q of ['세트 수 유지할 필요 없어요','세트 수 필수 조건은 풀어 줘','세트 수 유지는 취소','세트 수는 양보할게요']){
      await send('세트 수 필수');await send(q);
      await expect(log.locator(':scope > div').last()).not.toContainText('후보 1');
    }
  }else{
    await click(both);await click('둘 다 필수');await click(confirm);await send('모르겠어요');
    await send('세트 수 필수');
  }
  await send('후보 1 선택');await click('초안에 적용하고 재검토');
  await click('변경 결과 묻기 · 추가 수정');
  await field('운동계획 질문').fill('15분으로 줄여 줘');await click('묻기');
  await expect(page.getByLabel('기존 6세트 유지',{exact:true})).toHaveCount(cancel?0:1);
});

test('주간 변경에 다시 쓸 이동 일수는 이전 후보에서 정한 한도로 비교한다',async({page})=>{
  const {click,field,send}=await open(page);
  await click('계획으로 복귀');
  await page.getByText('회원 정보 확인·수정',{exact:true}).click();
  await page.getByText('운동 가능 요일 · 미지정',{exact:true}).click();
  for(const day of '월화수목금토일')await click(day+'요일 가능');
  const ask=async()=>{await field('운동계획 질문').fill('주간 일정을 바꿔 줘');await click('묻기');};
  await ask();await click('대안 비교 열기');await click('내 조건에 맞는 후보 묻기');
  await send('이동 일수 합 최소 필수');await click('후보 1 선택');await click('초안에 적용하고 재검토');
  await click('변경 결과 묻기 · 추가 수정');await ask();
  await expect(page.getByLabel('날짜 이동 합계 2일 이내')).toBeChecked();
  await click('선택한 조건으로 비교');
  const group=page.getByRole('group',{name:'검색에 유지하는 필수 조건'});
  await expect(group).toContainText('날짜 이동 합계 2일 이내');
  await field('자동 대안 기준').selectOption('redistribute_week');
  await expect(group).toContainText('날짜 이동 합계 2일 이내');
  await expect(page.locator('.alternative-results')).toContainText('필수 조건');
});
