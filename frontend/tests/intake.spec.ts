import { expect, test, type Page } from '@playwright/test';
import { conflict, prompts, revise, valid, type Answers } from '../src/studio/intake';

const button = (page: Page, name: string | RegExp) => page.getByRole('button',{name,exact:typeof name === 'string'});
const field = (page: Page, id: string) => page.locator('[data-field="'+id+'"]');
const answer = async (page: Page, id: string, name: string) =>
  field(page,id).getByRole('button',{name,exact:true}).click();
const next = (page: Page) => button(page,/^(다음|답변 확인)$/).click();
const finish = (page: Page) => button(page,'처음으로').click();

async function report(page: Page, partial = false) {
  await page.goto('/');
  await page.getByRole('button',{name:'내 결과지로 시작하기'}).click();
  await page.getByLabel('측정일',{exact:true}).fill('2025-01-05');
  for (const [name,value] of [['체중','72.0'],['골격근량','28.0'],['체지방량','18.0']]) {
    if (partial && name === '체지방량') continue;
    await page.getByLabel(name+' 값',{exact:true}).fill(value);
  }
  await button(page,/결과 해석 보기/).click();
}

async function goal(page: Page) {
  await button(page,'운동 전 상담하기').click();
  await answer(page,'goal','근비대');
  if (await field(page,'area').count()) await answer(page,'area','허벅지');
  await answer(page,'resistance','맨몸');
  await answer(page,'secondary','해당 없음');
  await next(page);
}

async function negative(page: Page, count: number) {
  await expect(button(page,'없어요')).toHaveCount(count);
  for (const b of await page.getByRole('button',{name:'없어요',exact:true}).all()) await b.click();
}

async function correct(page: Page) {
  await page.getByText(/잘못 알린 사실 정정|오입력 정정/).click();
  await button(page,'오입력·잘못 선택').click();
  await expect(button(page,/정정 반영/)).toBeDisabled();
  await page.getByLabel(/앞선 내용은/).check();
  await button(page,/정정 반영/).click();
}

test('원본 누락과 상충을 설명과 별도로 검사하고 입력 정밀도를 유지',async ({page}) => {
  await report(page,true);
  await button(page,'운동 전 상담하기').click();
  await expect(page.getByRole('alert')).toContainText('체지방량 미확인');
  await button(page,'결과지 입력 수정').click();
  await page.getByLabel('체지방량 값',{exact:true}).fill('80.0');
  await expect(button(page,'결과 해석 보기')).toBeDisabled();
  await expect(page.getByRole('alert')).toContainText('체중보다');
  await expect(page.getByLabel('골격근량 값')).toHaveAttribute('data-confirmed','true');
  await expect(page.getByLabel('체지방량 값',{exact:true})).toHaveValue('80.0');
});

test('운동 전 확인의 급성 신호를 뒤로 가기로 우회하지 않는다',async ({page}) => {
  let calls = 0;
  page.on('request',r => { if (r.method() === 'POST') calls++; });
  await report(page); await goal(page);
  await answer(page,'acute','있어요');
  await expect(page.getByRole('alert')).toContainText('즉시 구급차');
  await page.goBack();
  await expect(page.getByRole('alert')).toContainText('직접 운전하지 마세요');
  await page.reload();
  await expect(page.getByRole('alert')).toContainText('즉시 구급차');
  await finish(page);
  await expect(button(page,'내 결과지로 시작하기')).toBeVisible();
  expect(await page.evaluate(()=>sessionStorage.length)).toBe(0);
  expect(calls).toBe(0);
});

test('희망 목표·요일·장소·시간 승계, 미경험 경로와 정정 후 재검사',async ({page}) => {
  await report(page);
  await page.getByText(/질문에 관심사/).click();
  for (const choice of ['허벅지 근육 키우기','월','금']) await button(page,choice).click();
  await page.getByLabel('장소').selectOption('아파트');
  await page.getByLabel('한 번에').selectOption('20분');
  await button(page,/체지방량과 체지방률은/).click();
  await goal(page);
  await expect(button(page,/^다음$/)).toBeDisabled();
  await negative(page,6); await next(page);
  await negative(page,5); await next(page);
  await negative(page,5);
  await answer(page,'change','변화 없음');
  await answer(page,'intensity','중강도 이내 · 여유 있게');
  await expect(field(page,'intensity').locator('[aria-pressed=true]')).toHaveText('중강도 이내 · 여유 있게');
  await next(page);
  await answer(page,'period','활동 없음');
  await answer(page,'aerobic','해 본 적 없음');
  await answer(page,'strength','해 본 적 없음'); await next(page);
  await expect(field(page,'moves')).toHaveCount(0);
  await answer(page,'daily','혼자 안정적으로');
  await answer(page,'familiar','시범이 필요해요'); await next(page);
  for (const id of ['days','minutes','place']) await expect(field(page,id)).toHaveCount(0);
  await answer(page,'inclusive','모두 포함');
  for (const id of ['tools','prefer','avoid','barrier']) await answer(page,id,'해당 없음');
  await next(page);
  await expect(page.locator('.context')).toContainText('월·금 · 아파트 · 20분');
  await button(page,'이 내용으로 확인').click();
  await button(page,'첫 주 후보 확인하기').click();
  await expect(page.locator('.week')).toContainText('운동안을 만들지 않아요');
  await expect(page.getByRole('article')).toHaveCount(0);
  await button(page,'상담 응답으로 돌아가기').click();
  await button(page,'운동 여건 수정').click();
  await answer(page,'tools','의자'); await expect(button(page,'답변 확인')).toBeDisabled();
  await answer(page,'surface','안정적'); await next(page);
  await button(page,'이 내용으로 확인').click();
  await button(page,'결과지 입력 수정').click();
  await page.getByLabel('골격근량 값',{exact:true}).fill('28.00');
  await button(page,/결과 해석 보기/).click();
  await button(page,'운동 전 상담하기').click();
  await expect(page.locator('.ready')).toHaveCount(0);
  await expect(page.locator('.report-line')).toContainText('28.00 kg');
  await button(page,'이 내용으로 확인').click();
  await button(page,'활동 중·직후 수정').click();
  await answer(page,'past2','있었어요');
  await expect(page.locator('.ready')).toBeHidden();
  await expect(page.getByRole('alert')).toContainText('걷기');
  await correct(page);
  await expect(field(page,'acute').locator('[aria-pressed=true]')).toHaveCount(0);
  await button(page,'답변 보기').click();
  await expect(button(page,'이 내용으로 확인')).toBeDisabled();
  await expect(page.locator('.recap').filter({hasText:'운동 여건 수정'})).toContainText('의자');
  await finish(page);
  expect(await page.evaluate(() => localStorage.length)).toBe(0);
});

test('운동 도중 증상은 진료 사실만으로 풀리지 않고 재개 범위와 재선별 요구',async ({page}) => {
  await report(page); await goal(page);
  await negative(page,6); await next(page);
  await answer(page,'past2','있었어요');
  await expect(page.getByRole('alert')).toContainText('신속히');
  await expect(page.getByRole('alert')).not.toContainText(/119|구급차/);
  await page.getByText(/잘못 알린 사실/).click();
  await button(page,'과거 본인 증상').click();
  const proceed = button(page,/정정 반영/);
  for (const f of await page.getByRole('combobox').all()) {
    await expect(proceed).toBeDisabled();
    await f.selectOption({index:1});
  }
  await page.getByLabel('의료진과 확인한 재개 범위').selectOption({index:2});
  await expect(proceed).toBeDisabled();
  await page.getByLabel('의료진과 확인한 재개 범위').selectOption({index:1});
  await proceed.click();
  await expect(field(page,'acute')).toBeVisible();
  await expect(button(page,/^다음$/)).toBeDisabled();
  await answer(page,'acute','있어요');
  await expect(page.getByRole('alert')).toContainText('즉시 구급차');
});

test('불확실·별도 관리·지원 밖을 구분하고 오선택 정정 후 재확인',async ({page}) => {
  await report(page); await goal(page);
  await answer(page,'now3','잘 모르겠어요');
  await expect(field(page,'now3').getByRole('alert')).toBeVisible();
  await expect(page.locator('.advice')).toHaveCount(0);
  await negative(page,6); await next(page);
  await negative(page,5); await next(page);
  await answer(page,'special','있어요');
  await expect(page.getByRole('alert')).toContainText('지원 범위 밖');
  await correct(page);
  await expect(button(page,/^다음$/)).toBeDisabled();
});

test('문장 삭제, 모델 연결 실패와 재시도 뒤에도 선별 전 보류',async ({page}) => {
  await report(page);
  await button(page,'문장으로 질문하기').click();
  const box = page.getByLabel(/결과지에서 무엇/);
  await box.fill('운동하면 눈앞이 까매져요');
  await box.fill('아니에요');
  await button(page,/오입력 또는/).click();
  await page.route('**/intent',r => r.abort());
  await box.fill('운동 처방해 주세요');
  await button(page,'문장 분석').click();
  await button(page,'다시 시도').click();
  await button(page,'관심사와 질문 직접 선택').click();
  await button(page,'직접 선택한 내용만 남기기').click();
  await button(page,'보류 내용 확인').click();
  await expect(page.getByRole('alert')).toContainText('걷기');
});

test('경험과 방법 변경, 휴식·반복 단위, 장비 충돌과 독립 응답',() => {
  const i = {topics:[],minutes:'',place:'',days:[]};
  let a: Answers = {strength:'최근에 했어요',moves:'벽 밀기',frequency:'한 번',aerobic:'하다가 중단',
    'move.벽 밀기.method':'두 손 대고 팔 굽혔다 펴기','move.벽 밀기.reps':'8',tools:'의자'};
  const find = (id:string) => prompts(a,i).flat().find(q => q.id === id)!;
  expect(find('aerobicbreak')).toBeDefined();
  expect(find('liftDays')).toBeUndefined();
  a = revise(a,find('move.벽 밀기.method'),'고정된 벽 밀어 버티기',i);
  expect(find('move.벽 밀기.reps').unit).toBe('초');
  expect(a['move.벽 밀기.reps']).toBeUndefined();
  a = revise(a,find('move.벽 밀기.sets'),'2',i);
  expect(valid(find('move.벽 밀기.rest'),'0')).toBeFalsy();
  a = revise(a,find('strength'),'해 본 적 없음',i);
  expect(a.moves).toBeUndefined();
  expect(a.tools).toBe('의자');
  expect(conflict({...a,resistance:'밴드'})).toContain('장비');
  expect(valid(find('minutes'),'20분')).toBeFalsy();
});

test('과거 의식 소실 또는 시점이 다르면 재개하지 않는다',async ({page}) => {
  await report(page); await goal(page); await negative(page,6); await next(page);
  await answer(page,'past4','있었어요');
  await page.getByText(/잘못 알린 사실/).click();
  await button(page,'과거 본인 증상').click();
  for (const f of await page.getByRole('combobox').all()) await f.selectOption({index:1});
  for (const label of ['언제 있었나요?', '의식을 잃었나요?']) {
    await page.getByLabel(label).selectOption(label.startsWith('언제') ? '다른 때' : '아니요');
    await expect(button(page,/정정 반영/)).toBeDisabled();
    await page.getByLabel(label).selectOption({index:1});
  }
  await expect(button(page,/정정 반영/)).toBeEnabled();
});

test('활동 이력 상충과 희망 강도 미정을 의료진 의뢰와 구분',() => {
  expect(conflict({period:'3개월 내내',aerobic:'하다가 중단',aerobicbreak:'3개월 초과',strength:'해 본 적 없음'})).toContain('서로 달라요');
  const group = prompts({}, {topics:[],days:[],minutes:'',place:''})[3];
  for (const q of group.filter(q => ['change','intensity'].includes(q.id))) {
    expect(q.risk?.['잘 모르겠어요']).toBeUndefined();
    expect(valid(q,'잘 모르겠어요')).toBe(false);
  }
});

test('지운 문장의 보류는 같은 상담에서 다른 지면으로 바꿔도 남고 이전 여건은 지운다',async ({page}) => {
  await report(page);
  await button(page,'문장으로 질문하기').click();
  await page.getByLabel(/결과지에서 무엇/).fill('운동 중 눈앞이 캄캄해요.');
  await button(page,/오입력 또는/).click();
  await button(page,'관심사와 질문 직접 선택').click();
  await page.getByText(/질문에 관심사/).click();
  await page.getByLabel('장소').selectOption('아파트');
  await button(page,'결과지 입력 수정').click();
  page.once('dialog',d => d.accept());
  await page.getByLabel('결과지 선택').setInputFiles({
    name:'sample.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64'),
  });
  await page.getByLabel('측정일',{exact:true}).fill('2025-02-05');
  await page.getByLabel('체중 값',{exact:true}).fill('70.00');
  await button(page,/결과 해석 보기/).click();
  await expect(page.locator('.context')).toHaveCount(0);
  await button(page,'보류 내용 확인').click();
  await expect(page.getByRole('alert')).toContainText('걷기');
});

test('상담에서 직접 고른 여건은 뒤늦게 문장을 분석해도 덮지 않는다',async ({page}) => {
  await report(page); await goal(page);
  await button(page,'답변 보기').click();
  await button(page,'운동 여건 수정').click();
  await answer(page,'days','월');
  await answer(page,'place','집');
  await field(page,'minutes').locator('input').fill('20');
  await button(page,'설명으로 돌아가기').click();
  await button(page,'문장으로 질문하기').click();
  await page.route('**/intent',r => r.fulfill({json:{
    identity:r.request().postDataJSON().identity, confirmed:false, result:{followup:'confirm',
      items:[{intent:'gym',quote:'헬스장에서'},{intent:'minutes',quote:'12분'},{intent:'days',quote:'금요일'}]
        .map(i => ({...i,stance:'self'}))},
  }}));
  await page.getByLabel(/결과지에서 무엇/).fill('헬스장에서 금요일 12분');
  await button(page,'문장 분석').click();
  await expect(page.locator('.suggestion')).toContainText('기존 선택과 달라요');
  await expect(page.locator('.suggestion button')).toHaveCount(0);
  await button(page,'관심사와 질문 직접 선택').click();
  await expect(page.locator('.context')).toContainText('월 · 집 · 20분');
});

test('동작 해제·재선택과 평가받은 증상 범위는 항목마다 독립',() => {
  const i = {topics:[],minutes:'',place:'',days:[]};
  let a: Answers = {strength:'최근에 했어요',moves:'벽 밀기 · 덤벨 들기',
    'move.벽 밀기.reps':'8','move.덤벨 들기.reps':'7'};
  const moves = prompts(a,i).flat().find(q => q.id === 'moves')!;
  const evaluated = prompts(a,i,['move.벽 밀기.recovery']).flat().filter(q => q.choices.some(v => v.startsWith('앞서 평가')));
  expect(evaluated.map(q => q.id)).toEqual(['move.벽 밀기.recovery']);
  expect(evaluated[0].risk?.['증상·제한이 있었어요']).toBe('hold');
  a = revise(a,moves,'벽 밀기',i);
  expect(a['move.벽 밀기.reps']).toBe('8');
  expect(a['move.덤벨 들기.reps']).toBeUndefined();
  a = revise(a,moves,'',i);
  expect(valid(moves,a.moves)).toBe(false);
  expect(a['move.벽 밀기.reps']).toBeUndefined();
});

test('운동 응답을 바꿀 때 이미 평가한 시점과 새 증상을 구분한다',async ({page}) => {
  await report(page); await goal(page);
  await button(page,'답변 보기').click();
  await button(page,'최근 활동 수정').click();
  await answer(page,'period','3개월 내내');
  await answer(page,'aerobic','최근에 했어요');
  await answer(page,'strength','해 본 적 없음');
  await next(page); await button(page,'실제 수행 수정').click();
  await answer(page,'walkLast','지난 7일');
  await answer(page,'route','평지 걷기');
  await answer(page,'walkRecovery','둘 다 평소와 같음');
  await answer(page,'walkRecovery','증상·제한이 있었어요');
  await page.getByText(/잘못 알린 사실/).click();
  await button(page,'과거 본인 증상').click();
  for (const f of await page.getByRole('combobox').all()) await f.selectOption({index:1});
  await expect(button(page,/정정 반영/)).toBeDisabled();
  await page.getByLabel('언제 있었나요?').selectOption('운동 직후');
  await button(page,/정정 반영/).click();
  await button(page,'답변 보기').click();
  await button(page,'실제 수행 수정').click();
  await expect(field(page,'walkRecovery').locator('[aria-pressed=true]')).toHaveCount(0);
  await answer(page,'walkRecovery','앞서 평가받은 당시 증상 · 이후 재발 없음');
  await answer(page,'route','경사 걷기');
  await expect(button(page,/앞서 평가받은/)).toHaveCount(0);
  await answer(page,'walkRecovery','증상·제한이 있었어요');
  await expect(page.getByRole('alert')).toContainText('보류');
});

test('응답이 뒤집혀도 질문에 급성 표현을 추가한 뒤 분석 후보와 준비 상태는 복구되지 않는다',async ({page}) => {
  await report(page);
  await button(page,'문장으로 질문하기').click();
  await page.evaluate(() => {
    const send = window.fetch;
    window.fetch = (url, init) => {
      if (!String(url).endsWith('/intent')) return send(url,init);
      const {identity, text} = JSON.parse(String(init?.body));
      return new Promise(resolve => window.addEventListener('deliver'+text, () => resolve(Response.json({
        identity, confirmed:false, result:{followup:'confirm',items:[{intent:'minutes',quote:text,stance:'self'}]},
      })), {once:true}));
    };
  });
  const box = page.getByLabel(/결과지에서 무엇/);
  for (const time of ['20분','12분']) {
    await box.fill(time); await button(page,'문장 분석').click();
  }
  await box.fill('방금 갑자기 가슴이 눌려요');
  await page.evaluate(() => ['12분','20분'].forEach(t => window.dispatchEvent(new Event('deliver'+t))));
  await expect(page.getByRole('alert')).toContainText('즉시 구급차');
  await page.getByText(/오입력 또는/).click();
  await expect(box).toHaveValue('');
  await expect(page.locator('.suggestion,.ready')).toHaveCount(0);
});

test('기존 수행 시점·생활 과제·시간·부하가 달라지면 해당 반응을 다시 확인한다',() => {
  const i = {topics:[],minutes:'',place:'',days:[]};
  const evaluated = '앞서 평가받은 당시 증상 · 이후 재발 없음';
  const a: Answers = {goal:'일상 체력',task:'통근 걷기',limit:evaluated,
    strength:'최근에 했어요',moves:'덤벨 들기','move.덤벨 들기.kg':'2','move.덤벨 들기.recovery':evaluated,
    aerobic:'최근에 했어요',walkTime:'15',walkRecovery:evaluated};
  for (const [id,value,key] of [['task','계단 오르기','limit'],['walkTime','30','walkRecovery'],
    ['move.덤벨 들기.kg','20','move.덤벨 들기.recovery'],['aerobicbreak','3개월 초과','aerobicwhy']]) {
    const current = id === 'aerobicbreak' ? {...a,aerobic:'하다가 중단',aerobicwhy:evaluated} : a;
    const q = prompts(current,i).flat().find(q => q.id === id)!;
    expect(revise(current,q,value,i)[key]).toBeUndefined();
  }
});

async function prepareWeek(page:Page,short=false) {
  await report(page); if(short) {
    await button(page,'운동 전 상담하기').click();
    await answer(page,'goal','체지방 관리');
    await answer(page,'keep','일어나기 횟수');
    await answer(page,'sustain','걷기');
    await answer(page,'secondary','근육 유지');
    await next(page);
  } else await goal(page);
  await negative(page,6);await next(page);await negative(page,5);await next(page);
  await negative(page,5);
  const pick=(id:string,name:string)=>answer(page,id,name);
  const num=(id:string,n:string)=>field(page,id).locator('input').fill(n);
  await pick('change','변화 없음');await pick('intensity','중강도 이내 · 여유 있게');await next(page);
  await pick('period','3개월 내내');await pick('aerobic','최근에 했어요');await pick('strength','최근에 했어요');await next(page);
  await pick('walkLast','지난 7일');await pick('route','평지 걷기');await num('walkDays','3');await num('walkTime',short?'15':'20');
  await pick('talk','대화만 가능');await pick('commute',short?'별도':'포함');await pick('walkRecovery','둘 다 평소와 같음');
  await pick('liftLast','지난 7일');await pick('frequency',short?'한 번':'여러 차례');if(!short) await num('liftDays','2');
  for (const [move,method] of [['의자 일어나기','손 없이 천천히 앉기'],['벽 밀기','두 손 대고 팔 굽혔다 펴기']]) {
    const id='move.'+move+'.';
    await pick('moves',move);await pick(id+'method',method);
    await num(id+'sets',short?'1':'2');await num(id+'reps','8');if(!short) await num(id+'rest','90');
    await pick(id+'effort','조금 더 가능');await pick(id+'recovery','평소처럼 회복');
  }
  await next(page);
  for (const day of (short?['월','목']:['월','금'])) await pick('days',day);
  await pick('place','집');await num('minutes','20');await pick('inclusive','모두 포함');
  for (const tool of ['의자','벽']) await pick('tools',tool);
  await pick('surface','안정적');await pick('prefer','저항운동');await pick('avoid','뛰기');await pick('barrier','층간 소음');
  const click=(name:string)=>button(page,name).click();
  await next(page);await click('이 내용으로 확인');await click('첫 주 후보 확인하기');
  await expect(page.locator('.movement input')).toHaveCount(2);
  for (const box of await page.locator('.movement input').all()) await box.check();
  const day=(name:RegExp,value:string)=>page.getByRole('group',{name}).getByRole('button',{name:value,exact:true}).click();
  for (const v of (short?['월','목']:['월','금'])) await day(/가능한 날 중/,v);
  for (const v of (short?['화','수','토']:['화','목','토'])) await day(/기존 걷기/,v);
  if(!short) for (const v of ['화','목']) await day(/통근으로/,v);
  const select=(name:string,v:string)=>page.getByLabel(new RegExp(name)).selectOption(v);
  for (const [name,v] of [['제자리 걷기','4'],['한 세트 예산','60'],['세트 사이 휴식',short?'60':'90'],['별도 이동','30'],
    ['세트 후 전환',short?'30':'0'],['여유가 있으면',short?'2':'0'],['느린 걷기',short?'2':'3'],['가볍게 준비',short?'2':'4'],['천천히 정리',short?'2':'4']]) await select(name,v);
  await page.getByLabel(/최근에도 매번/).check();
  if(!short) {
    await select('가볍게 준비','2');
    await expect(button(page,'가능한 조합 보기')).toBeDisabled();
    await select('가볍게 준비','4');await page.getByLabel(/최근에도 매번/).check();
  }
  await click('가능한 조합 보기');
  return {click,select,pick};
}

test('첫 주 제안에서 시간 초과와 선택 변경을 대조하고 새 증상과 정정 뒤 재선별',async ({page})=>{
  const {click,select,pick}=await prepareWeek(page);
  const result=page.getByRole('article',{name:'검사한 첫 주'});
  const show=async (what:RegExp,total:string)=>{
    const choices=button(page,what);
    await expect(choices).toHaveCount(2);
    for (const option of await choices.all()) await option.click();
    await page.getByLabel(/선택한 순서/).check();
    await click('검사하고 첫 주 보기');
    await expect(result).toContainText('한 주 예상 · '+total);
    await expect(result).toContainText('중강도 목표 36분');
    await expect(result).not.toContainText('119');
    await expect(result).toContainText('평가와 재개 범위 확인 전에는 걷기도 보류');
  };
  await show(/의자 일어나기 2세트 .*벽 밀기 2세트/,'92분');
  await click('시간과 조합 다시 선택');
  await select('금요일 상한','12');
  await expect(page.locator('.week .context')).toContainText('금요일 · 두 세트 비교');
  await expect(page.locator('.pick [aria-pressed=true]')).toHaveCount(1);
  await select('월요일 상한','5');
  await expect(page.getByRole('alert')).toContainText('시간이 부족');
  await expect(result).toHaveCount(0);
  for (const v of ['월','금']) await select(v+'요일 상한','12');
  await expect(button(page,/의자 일어나기 2세트 .*벽 밀기/)).toHaveCount(0);
  await page.evaluate(()=>{
    const original=window.fetch;
    let calls=0;
    window.fetch=(url,options)=>{
      if (!String(url).endsWith('/compare')) return original(url,options);
      const {identity}=JSON.parse(String(options?.body));
      const n=++calls;
      const reply=(choice:string,reason:string)=>Response.json({identity,confirmed:false,result:{choice,reason}});
      if (n===1) return Promise.resolve(reply('upper','push'));
      return new Promise(resolve=>window.addEventListener('reply'+n,()=>{
        resolve(n===2?reply('both','variety'):reply('lower','legs'));
      },{once:true}));
    };
  });
  await click('로컬 모델로 비교');
  await expect(page.getByRole('status')).toContainText('확인하지 못했어요');
  await click('비교 다시 시도');await click('비교 취소');
  await button(page,'로컬 모델로 비교').evaluate(b=>{if(b instanceof HTMLButtonElement){b.click();b.click();}});
  await page.evaluate(()=>['reply3','reply2'].forEach(n=>window.dispatchEvent(new Event(n))));
  await expect(page.getByRole('status')).toContainText('의자 일어나기 두 세트');
  await expect(page.locator('.pick [aria-pressed=true]')).toHaveCount(0);
  await click('비교 다시 시도');
  await select('월요일 상한','11');
  await page.evaluate(()=>window.dispatchEvent(new Event('reply4')));
  await expect(page.getByRole('status')).toBeEmpty();
  await select('월요일 상한','12');
  await show(/의자 일어나기 1세트 .*벽 밀기 1세트/,'82분');
  await click('상담 응답으로 돌아가기');
  await click('설명으로 돌아가기');
  await page.getByLabel(/한 번에/).selectOption('12분');
  await click('운동 전 상담하기');
  await click('답변 보기');
  await click('운동 여건 수정');
  await pick('inclusive','모두 포함');await next(page);
  await click('이 내용으로 확인');await click('첫 주 후보 확인하기');
  await expect(page.getByLabel(/최근에도 매번/)).toBeChecked();
  await expect(page.locator('.movement input:checked')).toHaveCount(2);
  await click('가능한 조합 보기');
  await show(/의자 일어나기 1세트 .*벽 밀기 1세트/,'82분');
  await click('상담 응답으로 돌아가기');
  await expect(result).toHaveCount(0);
  await click('지금 상태 수정');
  await pick('pain','있어요');
  await expect(page.getByRole('alert')).toContainText('보류');
  await correct(page);
  await expect(field(page,'acute')).toBeVisible();
  await expect(result).toHaveCount(0);
  await finish(page);
});

async function adjustThursday(page:Page) {
  const {click}=await prepareWeek(page,true);
  const show=async (total:number)=>{
    await page.getByLabel(/선택한 순서/).check();
    await click('검사하고 첫 주 보기');
    await expect(page.locator('.week')).toContainText('한 주 예상 · '+total+'분');
    await expect(page.locator('.week')).toContainText('중강도 목표 33분');
  };
  const both=button(page,/의자 일어나기 1세트 .*벽 밀기 1세트/);
  await expect(both).toHaveCount(2);
  for (const option of await both.all()) await option.click();
  await show(69);
  await click('문장으로 조건 바꾸기');
  await page.getByLabel(/바꿀 저항운동/).fill('목요일만 준비부터 마무리까지 딱 10분이에요.');
  await click('규칙으로 구절 대조');
  await page.getByLabel(/지운 내용도/).check();
  await click('상한 확인하고 조합 다시 고르기');
  await expect(page.locator('.pick [aria-pressed=true]')).toHaveCount(1);
  await both.last().click();
  await show(67);
  await expect(page.locator('.difference')).toContainText('편한 걷기 2분 → 0초');
  await expect(page.locator('.download')).toHaveCount(0);
  await click('이 운동안 적용하기');
  return {click,show};
}

test('R10 최초 거절은 미실시, 출력 오류·재시도와 적용판 교체',async({page},info)=>{
  const {click}=await adjustThursday(page);
  await page.reload();
  await click('이해 확인 건너뛰기');
  await expect(page.locator('.delivery')).toContainText('미실시');
  await click('이 판으로 전달받기');
  await page.reload();
  await page.context().route('**/Pretendard-Regular.ttf',r=>r.fulfill({status:500}),{times:1});
  await click('PDF 준비하기');
  await click('PDF 다시 준비');
  const link=page.locator('.download');
  await expect(link).toBeVisible({timeout:15000});
  const download=page.waitForEvent('download');
  await link.click();
  const file=await download;
  expect(file.suggestedFilename().normalize('NFC')).toContain('적용1판');
  await file.saveAs(info.outputPath('synthetic-a.pdf'));
  const old=await link.getAttribute('href');
  await click('시간과 조합 다시 선택');
  await expect(link).toHaveCount(0);
  expect(await page.evaluate(async u=>fetch(u!).then(()=>true,()=>false),old)).toBeFalsy();
  await finish(page);
});

test('8회 오해 뒤 거절과 재적용으로 해제 불가, 출력 중 페이지 이탈 시 폐기',async({page})=>{
  const {click,show}=await adjustThursday(page);
  const first=()=>button(page,/바닥과 도구 고정/).click();
  await first();await click('8회씩 끝내고 나서 쉬어요');
  await expect(page.getByRole('alert')).toContainText('8회는 상한');
  await click('처음부터 다시 답하기');await click('다시 답하지 않기');
  await expect(button(page,'이 판으로 전달받기')).toHaveCount(0);
  await click('시간과 조합 다시 선택');
  await show(67);await click('이 운동안 적용하기');
  await expect(button(page,'이해 확인 건너뛰기')).toHaveCount(0);
  await first();await button(page,/횟수를 덜/).click();await button(page,/속도를 낮추고/).click();await button(page,/즉시 멈추고 신속히/).click();
  await click('이 판으로 전달받기');
  await click('PDF 준비하기');
  await click('PDF 준비 취소');
  await click('PDF 준비하기');
  await page.goBack();
  await expect(page.locator('.download,.delivery')).toHaveCount(0);
  await expect(page).toHaveURL(/plan\/week$/);
  await finish(page);
});

test('변경 분석 중복·취소·정정과 역전 응답, 보류 중 출력 금지',async({page})=>{
  const {click}=await adjustThursday(page);
  await click('문장으로 조건 바꾸기');
  const box=page.getByLabel(/바꿀 저항운동/);
  await page.evaluate(()=>{
    const original=window.fetch;
    let count=0;
    window.fetch=(url,init)=>{
      if(!String(url).endsWith('/adjust')) return original(url,init);
      const {identity}=JSON.parse(String(init?.body));
      return new Promise(resolve=>window.addEventListener('late'+(++count),()=>resolve(Response.json({
        identity,confirmed:false,spans:[{kind:'days',quote:'목요일'},{kind:'replace',quote:'12분'}],
      })),{once:true}));
    };
  });
  await box.fill('목요일 12분');
  await button(page,'로컬 모델로 변경 분석').evaluate(b=>{(b as HTMLButtonElement).click();(b as HTMLButtonElement).click();});
  await click('변경 분석 취소');
  await expect(box).toHaveValue('목요일 12분');
  await click('로컬 모델로 변경 분석');
  await box.fill('목요일 11분');
  await page.evaluate(()=>['late2','late1'].forEach(n=>window.dispatchEvent(new Event(n))));
  await expect(page.locator('.ready,.download')).toHaveCount(0);
  await click('로컬 모델로 변경 분석');
  await box.fill('운동하면 눈앞이 까매져요');
  await page.evaluate(()=>window.dispatchEvent(new Event('late3')));
  await expect(page.locator('.download,.week article,.adjust q')).toHaveCount(0);
  await click('운동 상담 잠그고 확인하기');
  await expect(page.getByRole('alert')).toContainText('보류');
  await expect(page.locator('.week,.download')).toHaveCount(0);
  await finish(page);
});

test('8회 오해 후 걷는 날이 먼저 와도 반복 상한 확인, 지면 정정은 직접 대조',async({page})=>{
  const {click}=await adjustThursday(page);
  await button(page,/바닥과 도구 고정/).click();await click('8회씩 끝내고 나서 쉬어요');
  await click('동작과 일정 다시 선택');
  await page.getByRole('group',{name:/가능한 날 중/}).getByRole('button',{name:'월',exact:true}).click();
  await click('가능한 조합 보기');
  await button(page,/의자 일어나기 1세트 .*벽 밀기 1세트/).click();
  await page.getByLabel(/선택한 순서/).check();
  await click('검사하고 첫 주 보기');
  await click('이 운동안 적용하기');
  await button(page,/평지와 짐을 확인/).click();
  await expect(button(page,/8회씩/)).toBeVisible();
  await expect(button(page,'이해 확인 건너뛰기')).toHaveCount(0);
  await click('문장으로 조건 바꾸기');
  const box=page.getByLabel(/바꿀 저항운동/);
  await box.fill('벽이 없고 휴식은 3분이에요');
  await box.fill('');
  await expect(button(page,'직접 시간과 조합 선택')).toBeDisabled();
  await box.fill('골격근량 정정');
  await box.fill('');
  await box.pressSequentially('체지방률');
  await box.fill('체지방률과 체중 둘 다 잘못 적었어요.');
  await click('결과지 다시 대조하기');
  await expect(page.getByLabel('체지방량 값')).toHaveAttribute('data-confirmed','false');
  await expect(page.getByLabel('체중 값')).toHaveAttribute('data-confirmed','false');
  await expect(page.getByLabel('골격근량 값')).toHaveAttribute('data-confirmed','false');
  await expect(page.locator('.week,.download')).toHaveCount(0);
  await finish(page);
});

test('변경 중 건강 신호를 우선하고 동시에 들어온 결과지 정정을 보존',async({page})=>{
  const {click}=await adjustThursday(page);
  await click('문장으로 조건 바꾸기');
  await page.getByLabel(/바꿀 저항운동/).fill('체중과 골격근량 둘 다 잘못 적었고 무릎이 아파');
  await expect(page.getByRole('alert')).toContainText('보류');
  await click('운동 상담 잠그고 확인하기');
  await correct(page);
  for(const name of ['체중','골격근량']) await expect(page.getByLabel(name+' 값')).toHaveAttribute('data-confirmed','false');
  await expect(page.getByLabel('체지방량 값')).toHaveAttribute('data-confirmed','true');
  await expect(page.locator('.week,.download')).toHaveCount(0);
  await finish(page);
});

test('변경 문장에서 시점이 완성되면 보류, 그 뒤 긴급 표현은 즉시 우선',async({page})=>{
  const {click}=await adjustThursday(page);
  await click('문장으로 조건 바꾸기');
  const box=page.getByLabel(/바꿀 저항운동/);
  await box.pressSequentially('운동하다가 실신한 적이 있습니다');
  await expect(page.getByRole('alert')).toContainText('보류');
  await box.pressSequentially('. 방금 갑자기 한쪽 팔에 힘이 빠졌어요');
  await expect(page.getByRole('alert')).toContainText('즉시 구급차');
  await box.fill('목요일 12분');
  await expect(page.getByRole('alert')).toContainText('즉시 구급차');
  await expect(button(page,'로컬 모델로 변경 분석')).toHaveCount(0);
  await click('운동 상담 잠그고 확인하기');
  await expect(page.getByRole('alert')).toContainText('즉시 구급차');
  await finish(page);
});

test('변경 입력의 긴급 신호는 뒤로 가기로 해제되지 않는다',async({page})=>{
  const {click}=await adjustThursday(page);
  await click('문장으로 조건 바꾸기');
  await page.getByLabel(/바꿀 저항운동/).fill('지금 숨이 차');
  await expect(page.getByRole('alert')).toContainText('즉시 구급차');
  await page.goBack();
  await expect(page).toHaveURL(/plan\/adjust$/);
  await page.goto('/plan/options');
  await expect(page).toHaveURL(/plan\/adjust$/);
  await expect(page.getByRole('alert')).toContainText('즉시 구급차');
  await click('운동 상담 잠그고 확인하기');
  await expect(page.getByRole('alert')).toContainText('즉시 구급차');
  await page.getByText(/오입력 정정/).click();
  await expect(button(page,'과거 본인 증상')).toHaveCount(0);
  await finish(page);
});

test('확인 전인 변경 문장은 뒤로 가기 후에도 유지한다',async({page})=>{
  const {click}=await adjustThursday(page);
  await click('문장으로 조건 바꾸기');
  const box=page.getByLabel(/바꿀 저항운동/);
  await box.fill('목요일 12분');
  await page.goBack();
  await expect(page).toHaveURL(/plan\/adjust$/);
  await expect(box).toHaveValue('목요일 12분');
  await expect(page.locator('.download')).toHaveCount(0);
  await finish(page);
});


test('중단 이유 미정은 해당 항목에서 수정하고 다른 응답은 보존한다',async({page})=>{
  await report(page);
  await goal(page);
  await negative(page,6); await next(page);
  await negative(page,5); await next(page);
  await answer(page,'change','변화 없음');
  await answer(page,'intensity','중강도 이내 · 여유 있게');
  await negative(page,5); await next(page);
  await answer(page,'period','3개월 내내');
  await answer(page,'aerobic','하다가 중단');
  await answer(page,'aerobicbreak','한 달 미만');
  await answer(page,'strength','최근에 했어요');
  await answer(page,'aerobicwhy','잘 모르겠어요');
  await page.reload();
  await expect(field(page,'aerobicwhy').getByRole('alert')).toBeVisible();
  await expect(page.locator('.advice')).toHaveCount(0);
  await expect(button(page,/^다음$/)).toBeDisabled();
  await answer(page,'aerobicwhy','시간·장소');
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(button(page,/^다음$/)).toBeEnabled();
});


test('전달 후 같은 설정을 다시 고르더라도 새 답변과 이전 적용판을 연결하지 않는다',async({page})=>{
  const {click}=await adjustThursday(page);
  await click('이해 확인 건너뛰기');
  await click('이 판으로 전달받기');
  await page.goto('/consult');
  await click('실제 수행 수정');
  await field(page,'walkTime').locator('input').fill('16');
  await page.reload();
  await expect(field(page,'walkTime').locator('input')).toHaveValue('16');
  const snapshot=await page.evaluate(()=>JSON.parse(sessionStorage.getItem('studio.session.v1')!));
  expect(snapshot.applied).toBeUndefined();
  expect(snapshot.delivery.stage).toBe('first');
  await page.goto('/plan/delivery');
  await expect(page).toHaveURL(/consult$/);
  await expect(page.locator('.download,.delivery')).toHaveCount(0);
});
