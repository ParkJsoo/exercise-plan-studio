import {expect,test,type Page} from '@playwright/test';
import {assistanceRequest} from '../src/studio/bodyChat/client';
import {nextField} from '../src/studio/bodyChat/interview';
import {choose,initial,prepare,reply,resolve,skip,type Session} from '../src/studio/bodyChat/session';
import {personalSeed} from '../src/studio/personal/planBridge';

const start:Session={...initial,phase:'exercise'};
const core:Session={...start,answers:{goal:'체력 키우기',activity:'생활 속 걷기',place:'집',minutes:'20분',experience:'운동 처음'}};
const send=(s:Session,text:string)=>reply(s,prepare(s,text));
const combined='주 2회, 월요일과 목요일에 가능하고 덤벨과 밴드가 있어요';

test('계획 조건을 먼저 말해도 확인한 뒤에만 반영하고 기존 면담의 우선순위를 지킨다',()=>{
  for(const s of [core,start]){
    const plan=prepare(s,combined);
    expect(assistanceRequest(s,plan)).toBeNull();
    const proposed=reply(s,plan);
    expect(proposed.answers).toEqual(s.answers);
    expect(proposed.pending).toEqual({frequency:'주 2회',weekdays:'월·목',equipment:'덤벨·밴드'});
    expect(nextField(resolve(proposed,true))).toBe(s===core?undefined:'goal');
    const selected=send(proposed,'횟수만 맞아요');
    expect(selected.answers.frequency).toBe('주 2회');
    expect(selected.pending).toEqual({weekdays:'월·목',equipment:'덤벨·밴드'});
    expect(nextField(resolve(selected,false))).toBe(s===core?'weekdays':'goal');
  }
  const mixed=send(start,'집에서 20분, 주 두 번, 화목');
  expect(mixed.pending).toEqual({place:'집',minutes:'20분',frequency:'주 2회',weekdays:'화·목'});
});

test('답변 생략과 수정 취소를 보존하고 새 조건의 복수 정정도 확인을 거친다',()=>{
  const weekly=resolve(send(core,'두 번이요'),true);
  expect(nextField(weekly)).toBe('weekdays');
  const deferred=skip(weekly);
  expect(nextField(deferred)).toBe('equipment');
  const ready=resolve(send(deferred,'없어요'),true);
  expect(ready.answers.equipment).toBe('장비 없음');
  expect(nextField(ready)).toBeUndefined();
  const editing=choose(ready,'frequency','');
  expect(skip(editing).answers).toEqual(ready.answers);
  const changed=send(ready,'횟수는 주 3회로 바꾸고 요일은 월수금으로 해줘');
  expect(changed.pending).toEqual({frequency:'주 3회',weekdays:'월·수·금'});
  expect(changed.answers).toEqual(ready.answers);
  const after=resolve(changed,true);
  expect(after.skipped).toEqual([]);
  expect(personalSeed(after,[],false).member).toMatchObject({daysPerWeek:3,availableWeekdays:[1,3,5],equipment:['맨몸']});
  expect(send(after,'주 3회가 아니라 주 2회').pending).toEqual({frequency:'주 2회'});
});

test('모호한 답과 측정 정정으로 운동 조건을 추측하지 않고 통증 보류를 우선한다',()=>{
  for(const text of ['주 2~3회','주 2회 또는 4회','예전에 주 3회','친구는 주 2회, 월수','월요일은 안 돼요','덤벨은 없어요']){
    const plan=prepare(core,text);
    expect(assistanceRequest(core,plan)).toBeNull();
    expect(reply(core,plan).pending,text).toBeUndefined();
  }
  expect(send(core,'주 2회, 무릎이 아파요').phase).toBe('held');
  expect(prepare(core,'주 2회, 체지방률을 잘못 입력했어요').revoke).toBe(true);
  expect(nextField(send(core,'체지방률이 뭔가요?'))).toBe('frequency');
});

test('주간 상한과 요일 한정 답변을 이전 계획에 바로 덮어쓰지 않는다',()=>{
  const original=resolve(send(core,'주 2회, 월수금, 장비 없음'),true);
  for(const text of ['주 1번만 가능해요','일주일에 한 번만 가능해요','주 1회만 가능해요','주 2회가 아니라 주 1회만 가능해요']){
    const next=send(original,text);
    expect(next.pending,text).toEqual({frequency:'주 1회'});
    expect(()=>personalSeed(next,[],false)).toThrow();
    expect(personalSeed(resolve(next,true),[],false).member.daysPerWeek).toBe(1);
  }
  for(const text of ['한 번만 가능해요','1회만 가능해요']){
    const accepted=resolve(send(core,text),true);
    expect(personalSeed(accepted,[],false).member.daysPerWeek).toBe(1);
  }
  const shifted=resolve(send(original,'월수금 말고 화요일과 목요일만 가능해요'),true);
  expect(shifted.answers.weekdays).toBe('화·목');
  expect(personalSeed(shifted,[],false).member.availableWeekdays).toEqual([2,4]);
  const monday=resolve(send(original,'월요일만 가능해요'),true);
  expect(personalSeed(monday,[],false).member.availableWeekdays).toEqual([1]);
  expect(personalSeed(resolve(send(original,'주말만 가능해요'),true),[],false).member.availableWeekdays).toEqual([6,7]);
  expect(()=>personalSeed(send(original,'격주 주말만 가능해요'),[],false)).toThrow();
  const changed=resolve(send(original,'주 2회 말고 주 3회'),true);
  expect(personalSeed(changed,[],false).member.daysPerWeek).toBe(3);
  const dumbbell=choose(original,'equipment','덤벨');
  const band=resolve(send(dumbbell,'장비는 덤벨 말고 밴드로 바꿔줘'),true);
  expect(personalSeed(band,[],false).member.equipment).toEqual(['밴드']);
  expect(()=>personalSeed(send(original,'걷기 말고 스쿼트'),[],false)).toThrow();
});

test('장비 무게 수정과 측정값 질문이 상담 중인 다른 값을 지우지 않는다',()=>{
  const measured:Session={...core,body:{measuredOn:'2025-01-01',device:'',conditions:'',source:'manual',
    confirmedAt:'2025-01-02T00:00:00.000Z',confirmedBy:'본인',values:[{metric:'fatPercent',value:24,unit:'%',page:null,region:''}]}};
  for(const text of ['덤벨 5kg가 아니라 3kg이에요','덤벨은 3kg으로 바꿔 주세요','5kg 덤벨이 아니라 3kg 덤벨이에요','장비는 2kg 덤벨로 바꿔줘','장비는 5kg 덤벨이 아니라 3kg 덤벨이에요']){
    const next=send(measured,text);
    expect(next.body).toBe(measured.body);
    expect(next.editing).toBe('equipment');
    expect(next.pending).toBeUndefined();
  }
  expect(send(measured,'장비는 2kg 덤벨로 바꾸고 체중은 60kg으로 정정해줘').body).toBeNull();
  const definition=send(measured,'체지방률 25%가 무슨 뜻인가요?');
  expect(definition.body).toBe(measured.body);
  expect(definition.turns.at(-1)?.answer).toContain('전체 체중');
  expect(definition.turns.at(-1)?.answer).not.toMatch(/24|25/);
  const draft=send(measured,combined);
  expect(send(draft,'24가 뭔지 알려 주세요').pending).toEqual(draft.pending);
});

async function interview(page:Page){
  const click=(name:string|RegExp)=>page.getByRole('button',{name,exact:typeof name==='string'}).click();
  await page.goto('/');
  await click(/운동 목표부터/);
  for(const label of ['체력 키우기','생활 속 걷기','집','20분','운동 처음'])await click(label);
  return click;
}

test('계획 질문은 로컬 AI를 추가 호출하지 않고 확정한 값만 공유한다',async({page})=>{
  const requests:string[]=[];
  await page.route('**/consultation/**',route=>{requests.push(route.request().url());return route.abort();});
  const click=await interview(page);
  await page.getByLabel(/이 기기의 AI로/).check();
  await page.getByLabel('체성분 질문').fill(combined);
  await click('질문 보내기');
  await click('모두 맞아요');
  await expect(page.getByRole('log').getByRole('button',{name:'계획 상담에 쓸 답변 고르기'})).toBeVisible();
  await click('요약·저장');
  await page.getByLabel('주당 횟수 함께 보기').uncheck();
  await click('전문가와 함께 보기');
  await click('전문가와 운동계획 준비');
  const form=page.getByRole('dialog',{name:'운동 조건 확인'});
  await expect(form.getByLabel('주당 가능 횟수')).toHaveValue('');
  await expect(form.getByLabel('운동 가능한 요일').locator('[aria-pressed=true]')).toHaveCount(2);
  await expect(form.getByLabel('사용 장비',{exact:true})).toHaveValue('custom');
  await expect(form).not.toContainText('주당 횟수 · 주 2회');
  expect(requests).toEqual([]);
});

test('요일 수 부족 안내, 수정, 저장 후 재개와 계획 입력을 연결한다',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  const click=await interview(page);
  for(const option of ['주 3회','월','목','요일 확인','장비 없음'])await click(option);
  await expect(page.getByRole('alert')).toContainText('가능한 요일이 2일');
  await click('주당 횟수 수정');
  await click('주 2회');
  await expect(page.getByRole('alert')).toHaveCount(0);
  await click('요약·저장');
  const password='synthetic-local-test';
  await page.getByLabel('개인 상담 비밀번호').fill(password);
  await page.getByLabel('비밀번호 확인').fill(password);
  await click('이 브라우저에 저장');
  await expect(page.getByRole('status')).toContainText('저장했어요');
  await page.reload();
  await click('내 운동');
  await page.getByLabel('개인 상담 비밀번호').fill(password);
  await click('기록 열기');
  await click('상담 다시 열기');
  await expect(page.getByRole('log')).toContainText('가능한 요일 · 월·목');
  await click('요약·저장');
  await click('전문가와 함께 보기');
  await click('전문가와 운동계획 준비');
  const form=page.getByRole('dialog',{name:'운동 조건 확인'});
  await expect(form.getByLabel('주당 가능 횟수')).toHaveValue('2');
  await expect(form.getByLabel('사용 장비',{exact:true})).toHaveValue('none');
  await expect(form.getByLabel('운동 가능한 요일').locator('[aria-pressed=true]')).toHaveCount(2);
});

test('모두 건너뛰면 없는 버튼 대신 답변을 다시 시작할 방법을 안내한다',async({page})=>{
  await page.goto('/');
  const button=(name:string)=>page.getByRole('button',{name,exact:true});
  await button('운동계획 상담 바로 시작').click();
  for(let n=0;n<5;n++)await button('이번 질문 건너뛰기').click();
  await expect(page.getByRole('log')).toContainText('답변할 항목 옆의 ‘수정’');
  await expect(button('요약·저장')).toHaveCount(0);
  await expect(button('계획 상담에 쓸 답변 고르기')).toHaveCount(0);
  await button('여기까지 들을게요').click();
  await expect(page.getByRole('log')).toContainText('답변하려면 ‘대화 이어가기’');
  await button('대화 이어가기').click();
  await button('목표 수정').click();
  await button('체력 키우기').click();
  await expect(button('요약·저장')).toBeVisible();
});

test('자연스러운 요일·장비 답변과 수치가 든 지표 질문을 분리한다',()=>{
  for(const text of ['화요일과 토요일 주 2회, 도구 없이 할 수 있어요','화요일과 토요일에 주 2회, 기구 없이 운동해요']){
    const proposed=send(core,text);
    expect(proposed.pending).toEqual({frequency:'주 2회',weekdays:'화·토',equipment:'장비 없음'});
    expect(personalSeed(resolve(proposed,true),[],false).member.equipment).toEqual(['맨몸']);
  }
  for(const text of ['도구 없이 할 수 없어요','기구 없이 하다가 아파요','덤벨 또는 기구 없이'])expect(send(core,text).pending?.equipment).toBeUndefined();
  const response=send(initial,'2026년 12월 14일에 체지방률 24%라는데 그게 무슨 뜻인가요?');
  expect(response.turns[0].topic).toBe('ratio');
  expect(response.body).toBeNull();
  expect(send(initial,'체지방률 24%가 아니라 25%').turns[0].topic).toBe('check');
});

test('좁은 화면에서 실패 안내 다음의 새 선택지도 보인다',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  const click=await interview(page);
  await page.getByLabel('운동 상담 답변').fill('날마다 달라요');
  await click('질문 보내기');
  await expect(page.getByText(/아직 반영하지 않았어요/)).toBeInViewport();
  for(const label of ['주 2회','월','금','요일 확인','장비 없음'])await click(label);
  await expect(page.getByRole('button',{name:'계획 상담에 쓸 답변 고르기'})).toBeInViewport();
});

test('입력 오류와 범위, 여러 시간, 알 수 없는 답을 구분하고 화면 안에서 다시 답한다',async({page})=>{
  await page.setViewportSize({width:390,height:740});
  const click=(name:string)=>page.getByRole('button',{name,exact:true}).click();
  await page.goto('/');
  for(const name of ['운동계획 상담 바로 시작','체력 키우기','생활 속 걷기','집'])await click(name);
  const input=page.getByLabel('운동 상담 답변');
  const status=page.getByRole('status');
  const panel=page.getByRole('region',{name:'운동 상담 내용'});
  for(const [text,reason] of [['   ','공백'],['가'.repeat(161),'160자'],['ㄴㅇㄹ','시간을 파악하지 못했어요'],
    ['오늘 비 올까요?','35분'],['999분','240분'],['30분 또는 50분','시간이 여러 개']]){
    await input.fill(text);
    if(!text.trim() || text.length>160)await expect(page.getByRole('button',{name:'질문 보내기'})).toBeDisabled();
    else await input.press('Enter');
    await expect(status).toContainText(reason);
    await expect(status).toBeInViewport({ratio:1});
    await expect(input).toHaveValue(text);
    await expect(input).toHaveAccessibleDescription(/아직 반영하지 않았어요/);
    await expect(panel).toContainText('기본 질문 4 / 5');
    await expect(panel).toContainText('장소 · 집');
  }
  await click('50분');
  await expect(input).toHaveValue('');
  await expect(panel).toContainText('가능 시간 · 50분');
  await expect(page.getByRole('log')).not.toContainText(/ㄴㅇㄹ|999분|30분 또는 50분/);
  await expect(status).toHaveCount(0);
  await click('운동 처음');
  await input.fill('주 2회, 월수, 장비 없음');
  await input.press('Enter');
  await expect(panel).toContainText('모두 맞아요');
  for(const text of ['??!', 'qwer','오늘 비 오지 않나요?','왜 그런지 설명해 줄 수 있지 않나요?']){
    await input.fill(text);
    await input.press('Enter');
    await expect(status).toContainText('어떤 제안');
    await expect(input).toHaveValue(text);
    await expect(panel).toContainText('주당 횟수 · 주 2회');
  }
  await input.fill('계획을 지워 줘');
  await input.press('Enter');
  await expect(status).toContainText('삭제할 수 없어요');
  await expect(panel).toContainText('주당 횟수 · 주 2회');
  await click('모두 맞아요');
  await expect(input).toHaveValue('');
  await input.fill('asdf');
  await input.press('Enter');
  await expect(status).toContainText('요청을 이해하지 못했어요');
  await click('입력 지우기');
  await expect(input).toHaveValue('');
  await expect(status).toHaveCount(0);
  await click('내 계획 만들기');
  await expect(page.getByLabel('만 나이')).toBeVisible();
});
