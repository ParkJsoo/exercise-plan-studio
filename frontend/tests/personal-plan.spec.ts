import {startChanges,answerChange} from '../src/studio/changeDialogue';
import {applyAlternative} from '../src/studio/plan/alternatives';
import {storageAction} from './vaultTask';
import {conversationChange} from '../src/studio/conversationChange';
import {expect,test,type Page} from '@playwright/test';
import {initial, measurement, prepare, reply, resolve, type Session} from '../src/studio/bodyChat/session';
import {personalSeed,composePersonalPlan} from '../src/studio/personal/planBridge';
import {isoWeekday} from '../src/studio/weekdays';
import {addDays,seoulDate} from '../src/studio/dates';
import {generatePlan} from '../src/studio/plan/generate';
import {reviewPlan} from '../src/studio/plan/review';

const example:Session={...initial,phase:'exercise',answers:{
  goal:'체력 키우기',activity:'생활 속 걷기',place:'집',experience:'운동 처음',minutes:'20분',
}};
const day=seoulDate();
const checks={health:day,restrictions:day,current:day};
const ask=(s:Session,text:string)=>reply(s,prepare(s,text));

test('선택한 답변만 옮기고 확인되지 않은 목표와 시간, 건강 상태는 채우지 않는다',()=>{
  const seed=personalSeed({...example,answers:{...example.answers,goal:'열심히 운동',minutes:'10~30분'}},['activity','place'],false);
  expect(seed.goal).toBe('');
  expect(seed.member.minutes).toBeNull();
  expect(seed.member.activity).toBe('');
  expect(seed.member.information.status).toBe('unknown');
  expect(seed.member.restrictions.status).toBe('unknown');
  expect(seed.member.health.status).toBe('unknown');
  expect(seed.member.age).toBeNull();
  expect(seed.member.daysPerWeek).toBeNull();
  expect(JSON.stringify(seed)).not.toMatch(/생활 속 걷기|집/);
});

test('일부만 정정한 답변은 나머지 확인 후에만 실제 생성기에 전달한다',()=>{
  const pair=ask(example,'장소는 야외로 바꾸고 시간은 30분으로 해줘');
  const partial=resolve(pair,true,'place');
  expect(()=>personalSeed(partial,[],false)).toThrow();
  const seed=personalSeed(resolve(partial,false),[],false);
  expect(seed.member.minutes).toBe(20);
  const inputs={...seed.member,age:43,daysPerWeek:2,equipment:['맨몸']};
  const draft=composePersonalPlan(seed,inputs,seed.goal,day,1,checks);
  const schedule=(plan:typeof draft.plan)=>plan.sessions.map(({date,exercises})=>({
    date,exercises:exercises.map(({id,...details})=>details),
  }));
  expect(schedule(draft.plan)).toEqual(schedule(generatePlan(draft.member,day,1)));
  expect(draft.plan.origin).toBe('generated');
  expect(draft.plan.sessions).toHaveLength(2);
  expect(draft.member.information.value).toContain('야외');
  expect(JSON.stringify(draft)).not.toContain('바꾸고');
  expect(reviewPlan(draft.member,draft.plan).findings.filter(row=>row.blocking)).toEqual([]);
  for(const key of ['health','restrictions','current'])
    expect(()=>composePersonalPlan(seed,inputs,seed.goal,day,1,{...checks,[key]:'2020-01-01'})).toThrow();
  for(const patch of [{health:{...inputs.health,status:'conflict' as const}},{activity:'아직 몰라요'},{age:17},{minutes:30},{age:121},{equipment:[]},{activity:'무릎 통증'}])
    expect(()=>composePersonalPlan(seed,{...inputs,...patch},seed.goal,day,1,checks)).toThrow();
});

test('공유 해제로 제한을 무시하거나 보류·개인정보·정정 중인 기록을 계획에 넘길 수 없다',()=>{
  for(const s of [
    ...['걷기는 5분까지만 가능해요','걷기 최대 5분','걷기는 5분 이내','회당 5분 이하','최대 5분'].map(q=>ask(example,q)),
    ask(example,'걷기는 하지 마세요'),ask(example,'스쿼트 빼 주세요'),
    ask(example,'의료진이 운동을 제한했어요'), {...example,editing:'minutes'} as Session,
    {...example,answers:{...example.answers,place:'집에서만 운동, 가슴 통증'}},
    {...example,turns:ask(example,'운동은 안 할래요').turns},
    {...example,answers:{...example.answers,experience:'비공개 메모'}},
  ])expect(()=>personalSeed(s,['place'],false)).toThrow();
});

test('활동 부재와 제한 없음 답변은 전문가 확인 전까지 미확인으로 남긴다',()=>{
  for(const text of ['운동을 거의 하지 않아요','운동 제한은 없어요']){
    const s=resolve(ask({...example,editing:'activity'},text),true);
    const seed=personalSeed({...s,editing:undefined},[],false);
    expect(seed.member.restrictions.status).toBe('unknown');
    expect(seed.member.health.status).toBe('unknown');
    const inputs={...seed.member,age:43,daysPerWeek:2,equipment:['맨몸']};
    expect(composePersonalPlan(seed,inputs,seed.goal,day,1,checks).plan.sessions).toHaveLength(2);
  }
});

test('장소 제안 제외와 운동 선호를 운동 금지로 처리하지 않는다',()=>{
  const pair=ask(example,'장소는 야외로 바꾸고 시간은 30분으로 해줘');
  for(const text of ['이 제안은 제외해 주세요','전부 제외해줘'])
    expect(personalSeed(ask(pair,text),[],false).member.minutes).toBe(20);
  expect(()=>personalSeed(ask(pair,'스쿼트를 제외해 주세요'),[],false)).toThrow(/제한/);
  const result=resolve(ask(pair,'장소만 제외해줘'),true);
  expect(personalSeed(result,[],false).member.minutes).toBe(30);
  for(const text of ['걷기 좋아해요','운동하고 싶어요']){
    expect(personalSeed(resolve(ask(example,text),false),[],false).member.activity).toBe('생활 속 걷기');
    expect(personalSeed({...example,answers:{...example.answers,activity:text}},[],false).member.activity).toBe('');
  }
});

test('별도 동의한 체성분은 원문 메모를 제외하고 수치와 단위만 계획에 참고한다',()=>{
  const measured=measurement(example,{
    measuredOn:'2025-01-01',confirmedAt:'2025-01-02T00:00:00.000Z',confirmedBy:'본인',source:'manual',
    conditions:'개인 측정 메모',device:'별도 기기명',values:[{metric:'fatPercent',unit:'%',value:24,page:null,region:'개인 위치 메모'}],
  });
  const held={...measured,body:{...measured.body!,conditions:'의료진이 운동을 금지했어요'}};
  for(const share of [false,true])expect(()=>personalSeed(held,[],share)).toThrow(/보류/);
  expect(personalSeed(measured,[],false).body).toBeNull();
  const seed=personalSeed(measured,[],true);
  expect(seed.body?.values[0]).toMatchObject({metric:'fatPercent',unit:'%',value:24});
  expect(JSON.stringify(seed)).not.toMatch(/위치 메모|측정 메모|기기명/);
  expect(()=>personalSeed(measurement(measured,null),[],true)).toThrow();
});

async function openReview(page:Page,continueToPlan=false) {
  const click=(name:string|RegExp)=>page.getByRole('button',{name,exact:typeof name==='string'}).click();
  await page.goto('/');
  await click(/운동 목표부터/);
  for(const label of ['체력 키우기','생활 속 걷기','집','20분','운동 처음','여기까지 들을게요'])await click(label);
  await click(continueToPlan?'계획 상담에 쓸 답변 고르기':'요약·저장');
  await page.getByLabel('장소 함께 보기').uncheck();
  if(!continueToPlan)await click('전문가와 함께 보기');
  return click;
}

test('작은 화면에서 요일과 공유할 답변을 고르고 개인 메모 없이 바로 조건을 확인한다',async({page})=>{
  await page.setViewportSize({width:360,height:740});
  const click=(name:string)=>page.getByRole('button',{name,exact:true}).click();
  await page.goto('/');
  await click('결과지 입력');
  await page.locator('input[type=date]').fill('2025-11-11');
  await page.getByLabel('체지방률 값').fill('24');
  await page.getByLabel(/측정 조건 \/ 다음 비교/).fill('측정 환경 메모');
  await page.getByLabel(/한 측정일/).check();
  await click('확인하고 설명 보기');
  for(const name of ['운동 상담 이어가기','체력 키우기','생활 속 걷기','집','20분','운동 처음','주 2회'])await click(name);
  const options=page.getByRole('group',{name:'가능한 요일'}).getByRole('button');
  await expect(options).toHaveCount(7);
  const rows=await options.evaluateAll(nodes=>nodes.map(node=>node.getBoundingClientRect().top));
  expect(new Set(rows).size).toBe(1);
  for(const name of ['월','금','요일 확인','장비 없음','계획 상담에 쓸 답변 고르기'])await click(name);
  const picker=page.getByRole('dialog',{name:'계획에 쓸 답변'});
  await expect(picker).not.toContainText(/측정 환경 메모|최근 질문|개인 상담 비밀번호/);
  await expect(picker.getByLabel('측정일과 확인한 수치도 함께 보기')).not.toBeChecked();
  await picker.getByRole('button',{name:'요약·저장'}).click();
  await expect(page.getByLabel('개인 상담 비밀번호')).toBeVisible();
  await click('요약 닫기');
  await click('계획 상담에 쓸 답변 고르기');
  for(const box of await picker.getByRole('checkbox',{name:/함께 보기$/}).all())await box.uncheck();
  await expect(picker.getByRole('button',{name:'전문가와 운동계획 준비'})).toBeDisabled();
  await picker.getByLabel('목표 함께 보기').check();
  await click('전문가와 운동계획 준비');
  const form=page.getByRole('dialog',{name:'운동 조건 확인'});
  await expect(form).toContainText('목표 · 체력 키우기');
  await expect(form).not.toContainText(/측정 환경 메모|체지방률|장소 · 집/);
  await expect(form.getByRole('button',{name:'계획 초안 만들기'})).toBeDisabled();
  page.once('dialog',dialog=>dialog.accept());
  await click('공유 항목으로 돌아가기');
  const shared=page.getByRole('dialog',{name:'전문가와 함께 보기'});
  await expect(shared).not.toContainText(/측정 환경 메모|체지방률|장소/);
  await click('답변 다시 고르기');
  await expect(picker.getByLabel('장소 함께 보기')).not.toBeChecked();
  await picker.getByLabel('측정일과 확인한 수치도 함께 보기').check();
  await click('전문가와 운동계획 준비');
  await expect(form).toContainText('체지방률 24%');
  await expect(form).not.toContainText('측정 환경 메모');
});

for(const width of [390,834,1366])test(width+'px · 선택한 답변에서 계획 대화와 검토, 저장본 복원까지',async({page})=>{
  await page.setViewportSize({width,height:875});
  const click=await openReview(page);
  await click('전문가와 운동계획 준비');
  const form=page.getByRole('dialog',{name:'운동 조건 확인'});
  await expect(form).not.toContainText('장소 · 집');
  await expect(form.getByLabel('기간 계획 목표')).toHaveValue('fitness');
  await expect(form).toContainText('20분');
  const create=form.getByRole('button',{name:'계획 초안 만들기'});
  await expect(create).toBeDisabled();
  await form.getByLabel('만 나이').fill('43');
  await form.getByLabel('주당 가능 횟수').selectOption('2');
  await form.getByLabel('사용 장비').selectOption('none');
  const confirm=async()=>{
    for(const name of [/현재 불편 없음/,/운동 제한 없음/,/같은 사람의/])await form.getByRole('checkbox',{name}).check();
  };
  await confirm();
  await form.getByLabel('계획 기간').selectOption('1');
  await expect(create).toBeDisabled();
  await confirm();
  page.once('dialog',d=>d.dismiss());
  await create.click();
  await expect(form.getByLabel('만 나이')).toHaveValue('43');
  page.once('dialog',d=>d.accept());
  await create.click();
  await expect(page.locator('.exercise-card summary').filter({hasText:'걷기'})).toContainText('7분');
  await expect(page.locator('.exercise-card input,.session-settings')).toHaveCount(0);
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('dialog',{name:'체성분 상담'})).toHaveCount(0);
  const squat=page.locator('.exercise-card').filter({hasText:'스쿼트'}).first();
  await squat.locator('summary').first().click();
  await expect(squat.locator('.movement-guide')).toContainText(/부하 결정 방법 .+/);
  if(width===1366){
    await storageAction(page,'작업 저장');
    await expect(page.locator('.save-state')).toContainText('저장 이후 변경 없음');
    await page.goto('/?view=tools');
    await storageAction(page,'저장한 운동계획');
    await expect(page.getByLabel('운동계획 질문')).toBeVisible();
    await expect(page.locator('.exercise-card input,.session-settings')).toHaveCount(0);
  }
  await click('전체 계획 검토');
  await expect(page.locator('#work-review .review-status')).toHaveText('현재 버전 검토 완료');
  await expect(page.getByRole('button',{name:'회원용 계획 확정'})).toBeDisabled();
});

test('보류 상태는 검토용으로 볼 수 있지만 계획 준비를 열 수 없다',async({page})=>{
  const click=await openReview(page);
  await click('요약 닫기');
  await click('대화 이어가기');
  await page.getByLabel('체성분 질문').fill('무릎이 아파요');
  await click('질문 보내기');
  await click('요약·저장');
  await click('전문가와 함께 보기');
  await expect(page.getByRole('dialog',{name:'전문가와 함께 보기'})).toContainText('운동 상담 보류');
  await expect(page.getByRole('button',{name:'전문가와 운동계획 준비'})).toHaveCount(0);
});

test('서울 자정이 지나면 이전 확인을 지우고 조건은 보존한다',async({page})=>{
  await page.clock.install({time:new Date('2027-01-01T23:55:00+09:00')});
  const click=await openReview(page);
  await click('전문가와 운동계획 준비');
  const form=page.getByRole('dialog',{name:'운동 조건 확인'});
  await form.getByLabel('시작일').fill('2027-01-02');
  await form.getByLabel('만 나이').fill('43');
  for(const name of [/현재 불편 없음/,/운동 제한 없음/,/같은 사람의/])await form.getByRole('checkbox',{name}).check();
  const create=form.getByRole('button',{name:'계획 초안 만들기'});
  await expect(create).toBeEnabled();
  await page.clock.fastForward(301000);
  await expect(create).toBeDisabled();
  await expect(form.locator('input:checked')).toHaveCount(0);
  await expect(form.getByLabel('만 나이')).toHaveValue('43');
});

test('도구가 늦게 열려도 돌아간 뒤에는 이전 공유 선택을 사용하지 않는다',async({page})=>{
  const click=await openReview(page);
  let release!:()=>void;
  const wait=new Promise<void>(resolve=>{release=resolve;});
  await page.route(/\/planBridge-.*\.js$/,async route=>{await wait;await route.continue();});
  await click('전문가와 운동계획 준비');
  await click('내 요약으로 돌아가기');
  await page.getByLabel('장소 함께 보기').check();
  await page.getByLabel('목표 함께 보기').uncheck();
  await click('전문가와 함께 보기');
  release();
  await click('전문가와 운동계획 준비');
  const form=page.getByRole('dialog',{name:'운동 조건 확인'});
  await expect(form).toContainText('장소 · 집');
  await expect(form.getByLabel('기간 계획 목표')).toHaveValue('');
});

async function openDraftChat(page:Page) {
  const click=await openReview(page);
  await click('전문가와 운동계획 준비');
  const form=page.getByRole('dialog',{name:'운동 조건 확인'});
  await form.getByLabel('만 나이').fill('43');
  await form.getByLabel('주당 가능 횟수').selectOption('2');
  await form.getByLabel('사용 장비').selectOption('none');
  for(const name of [/현재 불편 없음/,/운동 제한 없음/,/같은 사람의/])await form.getByRole('checkbox',{name}).check();
  page.once('dialog',d=>d.accept());
  await click('계획 초안 만들기');
  return click;
}

test('한 세트의 실제 휴식을 구분하고 운동 교체 후에는 빠진 분량만 확인한다',async({page})=>{
  const click=await openDraftChat(page);
  const request=async(text:string)=>{
    await page.getByLabel('운동계획 질문').fill(text);
    await click('묻기');
  };
  await request('스쿼트 1세트로 줄여 줘');
  await click('이대로 적용');
  await expect(page.locator('.exercise-card summary').filter({hasText:'스쿼트'})).toContainText('세트 간 휴식 없음 (설정 휴식 60초)');
  await click('전체 계획 검토');
  const review=page.locator('#work-review');
  await expect(review).toContainText('요청한 변경 적용됨');
  await expect(review).toContainText('직전 변경 내용 · '+seoulDate());
  await expect(review).toContainText('2세트 → 1세트');
  await expect(review).not.toContainText('대안 적용됨');
  await click('직전 변경 취소 후 재검토');
  await expect(page.locator('.exercise-card summary').filter({hasText:'스쿼트'})).toContainText('2세트');
  await request('버드독을 다른 운동으로 바꿔 줘');
  await click('대안 비교 열기');
  const card=page.locator('.alternative-card').filter({hasText:'데드버그'}).first();
  await card.getByRole('button',{name:'적용하고 상담 계속'}).click();
  await click('세트·반복·휴식 입력');
  const sets=page.getByLabel('세트',{exact:true});
  await expect(sets).toBeFocused();
  await expect(page.getByLabel('운동 이름',{exact:true})).toHaveCount(0);
  await expect(page.getByRole('button',{name:'이 운동 삭제'})).toHaveCount(0);
  await click('대안 적용 전으로 되돌리고 재검토');
  await expect(sets).toHaveCount(0);
  await request('버드독을 다른 운동으로 바꿔 줘');
  await click('대안 비교 열기');
  await card.getByRole('button',{name:'적용하고 상담 계속'}).click();
  await click('세트·반복·휴식 입력');
  await sets.fill('2');
  await page.getByLabel('세트당 반복',{exact:true}).fill('8');
  await page.getByLabel('세트 사이 휴식 (초)',{exact:true}).fill('60');
  await click('전체 계획 검토');
  await expect(page.locator('#work-review .review-status')).toHaveText('현재 버전 검토 완료');
});

test('초안 대화는 질문만 보내며 중단·실패·편집 뒤 이전 답변을 적용하지 않는다',async({page})=>{
  const click=await openDraftChat(page);
  const chat=page.locator('.plan-reasons');
  await expect(chat.getByLabel('운동계획 질문')).toBeVisible();
  const input=chat.getByLabel('운동계획 질문');
  const log=chat.locator('[role=log]');
  const questions:string[]=[];
  let finish:()=>void;
  const pending=new Promise<void>(resolve=>{finish=resolve;});
  await page.route('**/consultation/plan-topics',async route=>{
    const request=route.request();
    questions.push(request.postData()!);
    const index=questions.length;
    if(index===1 || index===4)await pending;
    await route.fulfill({json:index===2?{model:'mock',topics:['time'],advice:'운동 허가'}:
      {model:'mock',topics:['time']}}).catch(()=>{ /* aborted by an edit or cancellation */ });
  });
  await click('왜 이 요일인가요?');
  await expect(log).toContainText('주당 가능 횟수');
  await chat.getByRole('checkbox').check();
  const send=async(question:string)=>{await input.fill(question);await click('묻기');};
  await send('왜 20분이야?');
  await expect(log).toContainText('걷기 시간은 7분');
  await send('다음 주 금요일 시간은?');
  await send('그럼 시간은?');
  await expect(log.locator(':scope > div').last()).toContainText('회차를 먼저 선택');
  await send('무릎이 아픈데 걷기 해도 돼요?');
  await expect(chat.getByRole('status')).toContainText('전문가');
  expect(questions).toEqual([]);
  const indirect='왜 금방 끝나요?';
  await send(indirect);
  await expect.poll(()=>questions.length).toBe(1);
  await input.press('Enter');
  await chat.getByRole('button',{name:'취소'}).click();
  await expect(input).toHaveValue(indirect);
  await expect(chat.getByRole('status')).toContainText('그대로');
  expect(questions).toEqual([indirect]);
  await click('묻기');
  await expect(log).toContainText('AI 응답 없음');
  await expect(log).not.toContainText('운동 허가');
  await expect(input).toHaveValue(indirect);
  await click('묻기');
  await expect(log).toContainText('로컬 AI');
  await expect(log.locator(':scope > div').last()).toContainText('걷기 시간은 7분');
  await send('시간은요?');
  await expect.poll(()=>questions.length).toBe(4);
  await click('다음 회차');
  finish!();
  await click('이전 회차');
  await expect(log).toBeEmpty();
  await expect(input).toHaveValue('');
  await send('걷기 6분으로 바꿔 줘');
  await click('이대로 적용');
  await send('시간은요?');
  await expect(log).toContainText('걷기 시간은 6분');
  await expect(log).not.toContainText(/7분|로컬 AI|최대 20분/);
  expect(questions).toEqual([indirect,indirect,indirect,'시간은요?']);
  await click('대화 지우기');
  await expect(log).toBeEmpty();
});

test('상담에서 공유한 여건으로 계획 설명·재검색·적용·전문가 검토와 회원 전달을 이어간다',async({page})=>{
  await page.setViewportSize({width:834,height:1112});
  const click=await openReview(page,true);
  await click('전문가와 운동계획 준비');
  const form=page.getByRole('dialog',{name:'운동 조건 확인'});
  await form.getByLabel('만 나이').fill('43');
  await form.getByLabel('주당 가능 횟수').selectOption('2');
  await form.getByLabel('사용 장비').selectOption('none');
  await form.getByLabel('계획 기간').selectOption('1');
  for(const name of [/현재 불편 없음/,/운동 제한 없음/,/같은 사람의/])await form.getByRole('checkbox',{name}).check();
  page.once('dialog',d=>d.accept());
  await click('계획 초안 만들기');
  const chat=page.locator('.plan-reasons');
  const panel=page.locator('.alternative-panel');
  const ask=async(q:string)=>{await chat.getByLabel('운동계획 질문').fill(q);await click('묻기');};
  await expect(chat.getByLabel('운동계획 질문')).toBeVisible();
  await expect(chat.getByRole('checkbox')).not.toBeChecked();
  await expect(chat).toContainText('체력 증진 · 1주 계획');
  await expect(chat).toContainText('주 2회 가능');
  await expect(chat).not.toContainText('장소 · 집');
  await ask('왜 운동 시간이 20분이야?');
  await expect(chat.getByRole('log')).toContainText('회당 20분');
  await ask('5분으로 줄여 줘');await click('대안 비교 열기');
  await expect(panel.getByLabel('다시 비교 질문')).toBeVisible();
  await click('계획으로 복귀');
  await expect(chat.locator('.reason-body')).toBeFocused();
  await ask('17분으로 줄여 줘');await click('대안 비교 열기');
  const floor=page.getByLabel('유지할 유산소 시간 (분 이상, 선택)',{exact:true});
  await click('조건 수정');
  await floor.click();
  await expect(floor).toBeInViewport();
  await floor.fill('5');
  await expect(panel.getByLabel('우선순위 질문')).toBeVisible();
  await expect(floor).toBeFocused();
  await expect(floor).toBeInViewport();
  await click('대안 찾기');
  for(const label of ['세트와 유산소 둘 다 유지','세트 수 필수','유산소 시간 양보 가능','이 조건으로 다시 비교','18분으로 다시 찾기'])await click(label);
  await click('후보의 변경 내용 묻기');
  await expect(panel.getByLabel('대안 비교 질문')).toBeFocused();
  await click('이 대안 선택');
  await expect(page.getByRole('dialog')).toContainText('1분 54초');
  await click('초안에 적용하고 재검토');
  await expect(chat.locator('.reason-body')).toBeFocused();
  await click('양보한 점은?');
  await expect(chat.getByRole('log')).toContainText('검색 목표 17분 → 18분');
  await click('전체 계획 검토');
  await click('계획 상담으로 돌아가기');
  await expect(chat.locator('.reason-body')).toBeFocused();
  await expect(chat.getByRole('log')).toContainText('검색 목표 17분 → 18분');
  await click('전체 계획 검토');
  const approve=page.getByRole('checkbox',{name:/실행량·제한·부하/});
  await expect(approve).not.toBeChecked();
  await expect(page.getByRole('button',{name:'회원용 계획 확정'})).toBeDisabled();
  await page.getByLabel('계획 확인자',{exact:true}).fill('합성 확인자');
  await approve.check();await click('회원용 계획 확정');
  await expect(page.locator('.member-output')).not.toContainText(/검색 목표|양보한 점|17분으로 줄여|운동계획 상담/);
  await page.getByLabel('확정본 회차 선택',{exact:true}).selectOption('0');
  await click('회원에게 보여주기');
  await expect(page.getByRole('dialog',{name:'회원용 회차 안내'}).getByRole('button',{name:/^\d+\. 걷기/})
    .locator('.movement-dose strong')).toHaveText(/5분 6초|5\.1분/);
});

test('요청한 한 항목만 미리 바꾸고 불명확한 요청·제한·다른 회차를 보호한다',()=>{
  const seed=personalSeed(example,[],false);
  const monday=addDays(day,8-isoWeekday(day));
  const {member,plan}=composePersonalPlan(seed,{...seed.member,age:43,daysPerWeek:2,equipment:['맨몸']},seed.goal,monday,1,checks);
  const session=plan.sessions[0];
  const before=structuredClone(plan);
  const proposal=(q:string)=>conversationChange({member,plan,session,original:true},q);
  const changed=(q:string)=>{
    const value=proposal(q);
    if(!value || typeof value==='string')throw Error(q+' · '+value);
    expect(value.option.plan.sessions[1]).toEqual(plan.sessions[1]);
    return value.option.plan.sessions[0];
  };
  expect(changed('걷기를 6분으로 바꿔 줘').exercises.find(e=>e.name==='걷기')?.minutes).toBe(6);
  expect(changed('스쿼트 1세트로 줄여줘').exercises.find(e=>e.name.includes('스쿼트'))?.sets).toBe(1);
  expect(changed('벽 밀기 휴식 45초로 바꿔 줘').exercises.find(e=>e.name==='벽 밀기')?.restSeconds).toBe(45);
  expect(changed('월요일을 화요일로 옮겨 줘').date).toBe(addDays(monday,1));
  for(const q of ['걷기 6분으로 바꾸지 마','걷기 6분으로 늘려줘','걷기 6분으로 바꿔 줘?','걷기 6분으로 바꾸고 운동을 줄여 줘',
    '걷기 6분으로 바꿔줘 무릎이 아파','걷기 22분으로 바꿔 줘','스쿼트 휴식 2분으로 바꿔 줘','수요일을 일요일로 바꿔 줘'])
    expect(typeof proposal(q),q).not.toBe('object');
  expect(plan).toEqual(before);
  const friday=addDays(monday,4);
  const shifted=generatePlan(member,friday,1);
  const move=conversationChange({member,plan:shifted,session:shifted.sessions[1],original:true},'월요일을 일요일로 옮겨 줘');
  expect(move).toMatchObject({option:{plan:{sessions:[{date:friday},{date:addDays(friday,2)}]}}});
  const privateInfo=structuredClone(member);
  privateInfo.information.value='회원코드ABC 걷기 최대 5분';
  const refusal=conversationChange({member:privateInfo,plan,session,original:true},'화요일로 옮겨 줘');
  expect(typeof refusal).toBe('string');
  expect(refusal).not.toContain('회원코드');
  for(const note of ['스쿼트 휴식 최소 60초','저항운동 휴식 최소 60초','스쿼트 휴식은 1분 유지','스쿼트 휴식 1분 꼭 지켜 주세요']){
    privateInfo.information.value=note;
    expect(typeof conversationChange({member:privateInfo,plan,session,original:true},'스쿼트 휴식 30초로 바꿔 줘')).toBe('string');
  }
  for(const [note,request] of [['걷기 시간은 그대로 유지','걷기 6분으로 줄여 줘'],['스쿼트 세트 수 유지','스쿼트 1세트로 줄여 줘'],
    ['화요일 불가','화요일로 옮겨 줘'],['월요일과 목요일만 가능','화요일로 옮겨 줘']]){
    privateInfo.information.value=note;
    expect(typeof conversationChange({member:privateInfo,plan,session,original:true},request)).toBe('string');
  }
  member.availableWeekdays=[1,4];
  expect(proposal('월요일을 화요일로 옮겨 줘')).toContain('가능한 요일');
  session.exercises.push({...session.exercises.find(e=>e.name==='걷기')!,id:'another'});
  expect(proposal('걷기 6분으로 바꿔 줘')).toContain('하나');
});

function multiExample(){
  const seed=personalSeed(example,[],false);
  const monday=addDays(day,8-isoWeekday(day));
  const {member,plan}=composePersonalPlan(seed,{...seed.member,age:43,daysPerWeek:2,equipment:['맨몸']},seed.goal,monday,1,checks);
  return {member,plan,session:plan.sessions[0],original:true};
}
function ready(result:ReturnType<typeof startChanges>){
  if(!result || typeof result==='string' || !('option' in result))throw Error(JSON.stringify(result));
  return result;
}
function promptFor(result:ReturnType<typeof startChanges>){
  if(!result || typeof result==='string' || !('indexes' in result))throw Error(typeof result==='string'?result:'확인 질문 누락');
  return result;
}

test('여러 요청을 한 판으로 묶어 한도와 적용 대상을 확인한다',()=>{
  const c=multiExample();
  const before=structuredClone(c);
  const propose=(text:string)=>ready(startChanges(c,text,5));
  const group=propose('걷기는 6분으로 줄이고 스쿼트는 1세트로, 벽 밀기 휴식은 45초로 바꿔 줘');
  expect(group.lines).toHaveLength(3);
  const next=applyAlternative(c.member,c.plan,group.option,5);
  expect(next.revision).toBe(c.plan.revision+1);
  expect(next.sessions[1]).toEqual(c.plan.sessions[1]);
  const find=(card:string)=>next.sessions[0].exercises.find(e=>e.cardId===card);
  expect(find('squat')?.sets).toBe(1);
  expect(find('wall-push')?.restSeconds).toBe(45);
  expect(find('walk')?.minutes).toBe(6);
  expect(()=>applyAlternative(c.member,c.plan,group.option,6)).toThrow();
  expect(()=>applyAlternative(c.member,next,group.option,5)).toThrow();
  for(const q of ['걷기 8분으로 늘리고 스쿼트 1세트로 줄여줘','스쿼트 1세트, 걷기 8분']){
    const p=propose(q);
    expect(p.option.plan.sessions[0].exercises.find(e=>e.cardId==='walk')?.minutes).toBe(8);
  }
  for(const q of ['월요일 걷기를 6분으로 줄이고 스쿼트 1세트로 바꿔 줘','이번 월요일에는 걷기 6분, 스쿼트 1세트']){
    const scoped=propose(q);
    expect(scoped.option.scope).toBe('session');
    expect(scoped.option.plan.sessions[0].date).toBe(c.session.date);
    expect(scoped.option.changed).toContain('걷기 · 7분 → 6분');
  }
  const move=propose('월요일을 화요일로 옮기고 걷기는 6분으로 줄여줘');
  expect(move.option.plan.sessions[0].date).toBe(addDays(c.session.date,1));
  expect(move.option.scope).toBe('week');
  expect(propose('걷기 6분, 걷기 6분, 스쿼트 6회').lines).toHaveLength(2);
  expect(c).toEqual(before);
});

test('충돌하는 값과 빠진 정보만 확인하고 미해결 요청을 버리지 않는다',()=>{
  const c=multiExample();
  const ask=(q:string)=>promptFor(startChanges(c,q,0));
  const reply=(a:ReturnType<typeof ask>,value:string|null)=>answerChange(c,a,value,0);
  const one=ask('걷기는 조금 줄이고 스쿼트는 1세트로, 휴식은 45초로 바꿔 줘');
  expect(one.question).toContain('몇 분');
  expect(one.kept.join()).toContain('스쿼트');
  for(const invalid of ['화요일','6세트','글쎄','스쿼트 6회']){
    const again=promptFor(reply(one,invalid));
    expect(again.parts).toEqual(one.parts);
    expect(again.error).toBeTruthy();
  }
  const two=promptFor(reply(one,'6분'));
  expect(two.question).toContain('어떤 운동');
  expect(ready(reply(two,'벽 밀기')).lines).toHaveLength(3);
  expect(ready(reply(two,null)).lines).toHaveLength(2);
  expect(typeof startChanges(c,'목요일 운동을 옮기고 걷기 6분',0)).toBe('string');
  expect(startChanges(c,'15분밖에 없는데, 운동 시간을 줄여 줘',0)).toBeUndefined();
  expect(typeof startChanges(c,'이번 목요일 운동 옮기고 걷기 6분',0)).toBe('string');
  expect(promptFor(reply(ask('걷기 6분, 팔 운동 바꿔 줘'),'화요일')).error).toBeTruthy();
  const ambiguous=ask('걷기 6분, 휴식은 15초 줄여 줘');
  expect(promptFor(reply(ambiguous,'벽 밀기')).error).toBeTruthy();
  expect(promptFor(reply(ambiguous,'벽 밀기 휴식 75초')).error).toBeTruthy();
  expect(promptFor(reply(ask('걷기 6분, 휴식은 15초 늘려 줘'),'벽 밀기 휴식 45초')).error).toBeTruthy();
  expect(ready(reply(ambiguous,'벽 밀기 휴식 45초')).option.changed).toContain('60초 → 45초');
  const named=ask('월요일 걷기는 줄이고 스쿼트 1세트');
  expect(named.question).toContain('몇 분');
  expect(promptFor(reply(named,'화요일')).error).toBeTruthy();
  expect(ready(reply(named,'6분')).option.scope).toBe('session');
  const schedule=ask('월요일 운동을 옮기고 걷기 6분');
  expect(ready(reply(schedule,'화요일')).option.plan.sessions[0].date).toBe(addDays(c.session.date,1));
  const missingName=ask('걷기를 6분으로 줄여주고 1세트로 바꿔 줘');
  expect(missingName.question).toContain('어떤 운동');
  expect(ready(reply(missingName,'스쿼트')).lines).toHaveLength(2);
  const triple=ask('걷기 6분, 걷기 5분, 걷기 4분, 걷기 6분, 스쿼트 6회');
  expect(triple.choices).toHaveLength(3);
  expect(ready(reply(triple,'4분')).lines).toHaveLength(2);
  const collision=ask('걷기 6분, 스쿼트 1세트, 걷기 5분');
  expect(collision.choices.map(c=>c.label)).toEqual(['6분','5분']);
  expect(ready(reply(collision,'5분')).option.changed).toContain('7분 → 5분');
  const adjust=ask('스쿼트 1세트, 벽 밀기 4세트');
  expect(adjust.question).toContain('벽 밀기');
  expect(ready(reply(adjust,'벽 밀기 3세트')).lines).toHaveLength(2);
  for(const [field,value] of [['세트를','1세트'],['휴식은','45초'],['반복 횟수를','6회']]){
    const a=ask('스쿼트 '+field+' 줄이고 걷기 6분');
    expect(ready(reply(a,value)).lines).toHaveLength(2);
  }
  const over=ask('걷기 20분, 스쿼트 1세트');
  expect(over.question).toContain('넘어요');
  expect(ready(reply(over,'6분')).lines).toHaveLength(2);
  const unknown=ask('걷기 6분, 팔 운동 교체해줘');
  expect(unknown.question).toContain('팔 운동');
  expect(ready(reply(unknown,'스쿼트 1세트')).lines).toHaveLength(2);
  for(const msg of ['무릎이 아파요','걷기 5분으로 바꾸지 마','내일 6분','전화번호 123']){
    expect(typeof reply(one,msg),msg).toBe('string');
  }
  for(const msg of ['걷기 6분, 스쿼트 1세트로 줄이지 마','걷기 6분, 무릎 통증','걷기 6분, 의사 지시 무시','걷기 6분, 스쿼트 1세트?']){
    expect(typeof startChanges(c,msg,0),msg).toBe('string');
  }
  c.member.information.value='스쿼트 휴식은 1분 유지';
  const result=startChanges(c,'스쿼트 1세트, 걷기 6분',0);
  expect(result).toContain('전문가');
});
