// Replay only the public synthetic report in fresh browser contexts.
// Keep failures in the denominator. Never print page text or response bodies.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const { chromium, expect } = createRequire(new URL('../frontend/package.json', import.meta.url))('@playwright/test');
const sample = fileURLToPath(new URL('../public-docs/media/sample.png', import.meta.url));
const origin = 'http://127.0.0.1:8002';
const flags = process.argv.slice(2);
assert(flags.every(f => ['--model','--vision','--week','--handoff'].includes(f)), 'Usage: node tools/compare_intake.mjs [--model] [--vision] [--week] [--handoff]');
const handoff = flags.includes('--handoff');
const week = handoff || flags.includes('--week');
const vision = flags.includes('--vision');
const arms = flags.includes('--model') ? ['direct','sentence','retrieval'] : ['direct'];
const elapsed = start => Math.round(performance.now() - start);

async function trial(browser, mode, round) {
  const context = await browser.newContext({
    viewport:{width:1366,height:900}, locale:'ko-KR', timezoneId:'Asia/Seoul', serviceWorkers:'block',
  });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const model = mode !== 'direct';
  const row = { mode, round, step:'report', clicks:0, selects:0, inputs:0, characters:0, posts:0, errors:0 };
  const expected = [
    ...(vision ? ['/api/v1/body-input/read'] : []),
    ...(model ? ['/api/v1/report/intent'] : []),
    ...(mode === 'retrieval' ? ['/api/v1/report/evidence'] : []),
    ...(model ? ['/api/v1/report/intent'] : []),
  ];
  if (handoff && model) expected.push('/api/v1/report/adjust');
  if (week && model) expected.push('/api/v1/report/compare');
  page.on('pageerror', () => row.errors++);
  await context.route('**/*', route => {
    const req = route.request(), url = new URL(req.url());
    if (url.origin !== origin || (req.method() !== 'GET' &&
      (req.method() !== 'POST' || url.pathname !== expected[row.posts++]))) {
      row.errors++;
      return route.abort();
    }
    return route.continue();
  });
  const button = name => page.getByRole('button',{name,exact:typeof name === 'string'});
  const label = name => page.getByLabel(name,{exact:typeof name === 'string'});
  const field = id => page.locator('[data-field="'+id+'"]');
  async function click(node) { row.clicks++; await node.click(); }
  const press = name => click(button(name));
  const pick = (id,name) => click(field(id).getByRole('button',{name,exact:true}));
  async function fill(node, value) {
    row.inputs++;
    row.characters += value.length;
    await node.fill(value);
  }
  async function negatives(count) {
    const options = await button('없어요').all();
    assert.equal(options.length,count);
    for (const option of options) await click(option);
    await press(/^다음 · /);
  }
  const start = performance.now();
  try {
    await page.goto(origin);
    await click(label(/만 19/));
    await click(label(/동의해요/));
    await press('내 결과지 확인하기');
    await label('결과지 선택').setInputFiles(sample);
    await page.locator('.sheet-image img').evaluate(img => img.decode());
    if (vision) {
      await press('결과지에서 값 읽기');
      await expect(label('측정일')).toHaveValue('2026-12-28',{timeout:68000});
    } else await fill(label('측정일'),'2026-12-28');
    await press('원본 확대');
    await click(label(/기종과 상단/));
    await press('골격근량 원본 대조');
    await press('확인값으로 돌아가기');
    for (const [name,value] of [['키','170'],['체중','72.0'],['골격근량','28.0'],['체지방량','18.0'],['체지방률','25.0']]) {
      const input = label(name+' 값');
      if (!vision) await fill(input,value);
      await expect(input).toHaveValue(value);
      await click(label(name+' 대조 완료'));
    }
    const confirm = /확인하고 설명 보기/;
    await press(confirm);
    row.step = 'question';
    const question = performance.now();
    const ask = /결과지에서 무엇/;
    const ratio = /체지방량과 체지방률은/;
    const article = page.getByRole('article');
    const formula = '18.0 ÷ 72.0 × 100 = 25.0%';
    if (model) {
      await press('문장으로 질문하기');
      await fill(label(ask),'지방이 18인데 옆에는 왜 25예요? 허벅지를 키우고 싶고 월·금엔 집에서 20분 돼요.');
      await press('문장 분석');
      await expect(page.locator('.span')).toHaveCount(5,{timeout:35000});
      await press('확인하고 설명 열기');
    } else {
      await click(page.getByText(/질문에 관심사/));
      for (const name of ['허벅지 근육 키우기','월','금']) await press(name);
      for (const [name,value] of [['장소','집'],['한 번에','20분']]) {
        row.selects++;
        await label(new RegExp(name)).selectOption(value);
      }
      await press(ratio);
    }
    await expect(page.locator('.context')).toContainText('허벅지 근육 키우기 · 월·금 · 집 · 20분');
    if (mode === 'retrieval') {
      await press('로컬 근거 검색');
      await expect(page.locator('.claim')).toHaveCount(2,{timeout:35000});
    }
    await expect(article).toContainText(formula);
    row.questionMs = elapsed(question);
    if (mode === 'retrieval') {
      await click(page.locator('.claim summary').first());
      await click(page.locator('.trace summary'));
    } else await click(page.getByText('출처와 적용 한계'));
    await expect(article.locator('a')).toHaveCount(2);
    row.step = 'correction';
    if (model) {
      await press('문장으로 질문하기');
      await fill(label(ask),'체지방률 25가 아니라 24예요.');
      await press('문장 분석');
      await expect(page.locator('.suggestion p').first()).toContainText('24예요',{timeout:35000});
      await press('체지방률 다시 대조');
    } else await press('결과지 입력 수정');
    await expect(label('체지방률 값')).toHaveValue('25.0');
    await fill(label('체지방률 값'),'24.0');
    await expect(label('체중 대조 완료')).toBeDisabled();
    await press(confirm);
    if (model) await press(ratio);
    await expect(article).toContainText('수치 상충');
    await expect(article.locator('a,.calculation')).toHaveCount(0);
    await press('결과지 입력 수정');
    await fill(label('체지방률 값'),'25.0');
    await expect(label('골격근량 대조 완료')).toBeChecked();
    for (const name of ['체중','체지방량','체지방률']) await click(label(name+' 대조 완료'));
    await press(confirm);
    await expect(article).toContainText(formula);

    row.step = 'interview';
    const interview = performance.now();
    await press('운동 전 상담하기');
    await expect(field('area')).toHaveCount(0);
    await pick('goal','근비대');
    await expect(field('area')).toHaveCount(0);
    await pick('resistance','맨몸');
    await pick('secondary','해당 없음');
    await press(/^다음 · /);
    await negatives(6);
    await negatives(5);
    await pick('change','변화 없음');
    await pick('intensity','중강도 이내 · 여유 있게');
    await negatives(5);
    await pick('period','3개월 내내');
    await pick('aerobic','최근에 했어요');
    await pick('strength','최근에 했어요');
    await press(/^다음 · /);
    await pick('walkLast','지난 7일');
    await pick('route','평지 걷기');
    await fill(field('walkDays').locator('input'),'3');
    await fill(field('walkTime').locator('input'),week?'20':'15');
    await pick('talk','대화만 가능');
    await pick('commute',week?'포함':'별도');
    await pick('walkRecovery','둘 다 평소와 같음');
    await pick('liftLast','지난 7일');
    await pick('frequency',week?'여러 차례':'한 번');
    if (week) await fill(field('liftDays').locator('input'),'2');
    for (const [move,method] of [['의자 일어나기','손 없이 천천히 앉기'],['벽 밀기','두 손 대고 팔 굽혔다 펴기']]) {
      const prefix = 'move.'+move+'.';
      await pick('moves',move);
      await pick(prefix+'method',method);
      await fill(field(prefix+'sets').locator('input'),week?'2':'1');
      if (week) await fill(field(prefix+'rest').locator('input'),'90');
      await fill(field(prefix+'reps').locator('input'),'8');
      await pick(prefix+'effort','조금 더 가능');
      await pick(prefix+'recovery','평소처럼 회복');
    }
    await press(/^다음 · /);
    for (const id of ['days','place','minutes']) await expect(field(id)).toHaveCount(0);
    await pick('inclusive','모두 포함');
    await pick('tools','의자');
    await pick('tools','벽');
    await pick('surface','안정적');
    await pick('prefer','저항운동');
    await pick('avoid','뛰기');
    await pick('barrier','층간 소음');
    await press('답변 대조하기');
    await expect(page.locator('.pending')).toHaveCount(0);
    await expect(page.locator('.context')).toContainText('월·금 · 집 · 20분');
    await press('이 내용으로 확인');
    await expect(page.locator('.ready')).toBeVisible();
    if (week) {
      row.step='week';
      const startWeek=performance.now();
      const select=async (name,v)=>{ row.selects++; await label(new RegExp(name)).selectOption(String(v)); };
      const day=(name,value)=>click(page.getByRole('group',{name}).getByRole('button',{name:value,exact:true}));
      const show=async (choice,total)=>{
        const matches=button(choice);
        await expect(matches).toHaveCount(2);
        for (const b of await matches.all()) await click(b);
        await click(label(/선택한 순서/));
        await press('검사하고 첫 주 보기');
        const result=page.getByRole('article',{name:'검사한 첫 주'});
        await expect(result).toContainText('한 주 예상 · '+total);
        await expect(result).toContainText('중강도 목표 36분');
      };
      await press('첫 주 후보 확인하기');
      for (const box of await page.locator('.movement input').all()) await click(box);
      for (const v of ['월','금']) await day(/가능한 날 중/,v);
      for (const [name,v] of [['제자리 걷기',4],['한 세트 예산',60],['세트 사이 휴식',90],['별도 이동',30],
        ['세트 후 전환',0],['여유가 있으면',0],['느린 걷기',3]]) await select(name,v);
      for (const v of ['화','목','토']) await day(/기존 걷기/,v);
      for (const v of ['화','목']) await day(/통근으로/,v);
      await select('가볍게 준비',4);
      await select('천천히 정리',4);
      await click(label(/최근에도 매번/));
      await press('가능한 조합 보기');
      await show(/의자 일어나기 2세트 .*벽 밀기 2세트/,'92분');
      await click(page.locator('.week-grid summary').nth(1));
      await expect(page.locator('.week-grid details[open]')).toContainText('중강도 12분');
      if (handoff) {
        await press('왜 이 운동인가요?');
        await expect(page.locator('#why-week')).toBeFocused();
      }
      if (handoff && model) {
        row.step='adjustment';
        const t=performance.now();
        await press('문장으로 조건 바꾸기');
        await fill(label(/바꿀 저항운동/),'월·금 20분은 취소하고 둘 다 12분이요. 두 동작 다 남겨 주세요.');
        await press('로컬 모델로 변경 분석');
        await expect(page.locator('.adjust q')).toHaveText(
          ['월·금','20분은 취소하고','둘 다','12분','두 동작 다 남겨 주세요'],{timeout:35000});
        await click(label(/지운 내용도/));
        await press('상한 확인하고 조합 다시 고르기');
        for (const v of ['월','금']) await expect(label(new RegExp(v+'요일 상한'))).toHaveValue('12');
        row.adjustmentMs=elapsed(t);
      } else {
        await press('시간과 조합 다시 선택');
        for (const v of ['월','금']) await select(v+'요일 상한',12);
      }
      await expect(button(/의자 일어나기 2세트 .*벽 밀기/)).toHaveCount(0);
      if (model) {
        row.step='comparison';
        const t=performance.now();
        await press('로컬 모델로 비교');
        await expect(page.getByRole('status')).toContainText('의자 일어나기 두 세트',{timeout:35000});
        row.compareMs=elapsed(t);
        await expect(page.locator('.pick [aria-pressed=true]')).toHaveCount(0);
      }
      row.step='reselection';
      await show(/의자 일어나기 1세트 .*벽 밀기 1세트/,'82분');
      if (handoff) {
        row.step='delivery';
        const t=performance.now();
        const difference=page.locator('.difference');
        await expect(difference).toContainText('92분 → 82분');
        await expect(difference).toContainText('중강도 목표 36분 유지');
        await expect(page.locator('.download')).toHaveCount(0);
        await press('이 운동안 적용하기');
        await press(/바닥과 도구 고정/);
        await press(/횟수를 덜/);
        await press(/속도를 낮추고/);
        await press(/즉시 멈추고 신속히/);
        await press('이 판으로 전달받기');
        await press('PDF 준비하기');
        const link=page.locator('.download');
        await expect(link).toBeVisible({timeout:32000});
        const download=page.waitForEvent('download');
        await click(link);
        const file=await download;
        assert.equal(await file.failure(),null);
        assert.equal(file.suggestedFilename().normalize('NFC'),'첫주-적용1판.pdf');
        row.deliveryMs=elapsed(t);
      } else await press('상담 응답으로 돌아가기');
      row.weekMs=elapsed(startWeek);
    }
    if (!handoff) {
      await press('운동 여건 수정');
      await pick('tools','벽');
      await pick('surface','안정적');
      await press('답변 대조하기');
      await press('이 내용으로 확인');
      await expect(page.locator('.ready')).toBeVisible();
      await expect(page.locator('.recap').last().getByText('사용 가능한 장비').locator('..').locator('b')).toHaveText('의자');
      if (week) {
        row.step='equipment';
        await press('첫 주 후보 확인하기');
        await expect(page.locator('.week')).toContainText('벽 밀기 제외');
        await expect(page.locator('.movement')).toHaveCount(1);
        await expect(label(/최근에도 매번/)).toBeChecked();
      }
    }
    row.interviewMs = elapsed(interview)-(row.weekMs??0);
    row.step = 'exit';
    await press('마치고 입력 지우기');
    await expect(button('내 결과지 확인하기')).toBeDisabled();
    assert.equal(await page.evaluate(() => localStorage.length + sessionStorage.length),0);
    assert.equal(row.posts,expected.length);
    assert.equal(row.errors,0);
    row.step = 'complete';
  } catch {
    row.errors++;
    process.exitCode = 1;
  } finally {
    row.totalMs = elapsed(start);
    console.log(JSON.stringify(row));
    await context.close();
  }
}

const browser = await chromium.launch({executablePath:process.env.AUDITOR_CHROME_PATH || undefined});
try {
  console.log(JSON.stringify({browser:browser.version(),vision,week,handoff,arms}));
  for (let round=0; round<3; round++) {
    for (const mode of [...arms.slice(round),...arms.slice(0,round)]) await trial(browser,mode,round+1);
  }
} finally {
  await browser.close();
}
