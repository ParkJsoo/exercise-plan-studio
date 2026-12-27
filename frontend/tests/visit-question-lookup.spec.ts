import { test,expect,type Page } from '@playwright/test';
import { actions } from './browserTask';
import { newVisit } from '../src/studio/visitModel';
import { lookupContext } from '../src/studio/visit/questionLookup';

const question='WHO 성인 중강도 유산소 활동 시간은 몇 분인가요?';
const path='/api/v1/consultation/library';
const clock=new Date('2026-12-27T02:30:00Z');
async function interview(page:Page,band=''){
  const {field,hit,fill}=actions(page);
  await page.clock.setFixedTime(clock);
  await page.goto('/');
  await hit('상담 시작');
  if(band)await field('연령대 (참고용)').selectOption(band);
  await hit('면담 시작');
  await fill('면담 답변',question);
  await hit('답변 기록');
  await expect(page.locator('.guided-question')).toHaveAttribute('data-topic','review');
}

for(const [width,height] of [[1366,880],[834,1112],[390,844]])test.describe('질문 대조 '+width,()=>{
  test.use({viewport:{width,height},hasTouch:width<1000});
  test('면담에서 원문 한 질문으로만 검색하고 상담자의 설명만 전달한다',async({page},info)=>{
    const {field,button,hit,fill,fits}=actions(page);
    const requests:string[]=[];
    page.on('request',r=>{if(r.url().includes('/api/'))requests.push(r.method()+' '+new URL(r.url()).pathname+new URL(r.url()).search);});
    await interview(page,'40대');
    expect(requests).toEqual([]);
    await hit('질문 근거 찾기');
    const evidence=page.getByLabel('문헌 검토');
    await expect(evidence.getByRole('link')).toHaveAttribute('href',/^https:\/\/www\.who\.int\//);
    await expect(evidence.getByRole('link')).toContainText('PDF 42');
    await expect(evidence).toContainText(/150.*300분/);
    await expect(evidence).not.toContainText('who-moderate@');
    expect(requests).toEqual(['GET '+path]);
    await fits();
    await page.screenshot({path:info.outputPath('lookup.png')});
    await hit('여기까지 정리');
    await field('방문 이유 선택').selectOption('생활 속 활동 방법');
    await field('반영 · 회원용 질문').check();
    await hit('선택한 내용 반영');
    await expect(field('오늘 상담의 요점')).toHaveValue('');
    await hit('질문 근거 찾기');
    await expect(evidence.getByRole('link')).toBeVisible();
    await fill('오늘 상담의 요점','주간 활동량에 대한 일반 기준을 함께 확인했습니다.');
    await expect(evidence).toHaveCount(0);
    await fill('먼저 확인하거나 다시 상담할 내용','현재 활동량은 담당자와 확인하세요.');
    await fill('확인 상담자','검수');
    await fill('방문자가 말한 내용·질문 기회 기록','합성 내부 기록');
    await hit('현재 상담 내용 검토');
    if(await button('안내문 대조 후 확인란으로 이동').isVisible())await hit('안내문 대조 후 확인란으로 이동');
    await page.getByRole('checkbox',{name:/상담자로서 요점/}).check();
    await hit('방문자 안내문 확정');
    const guide=field('방문자용 확정 안내문');
    await expect(guide).toContainText('주간 활동량에 대한 일반 기준을 함께 확인했습니다.');
    await expect(guide).not.toContainText(/150|PDF 42|합성 내부|일치하지|문헌 근거/);
  });
});

test('연령대 불일치를 보류하고 새 입력과 수정 중에 이전 결과를 노출하지 않는다',async({page})=>{
  const {field,hit,fill}=actions(page);
  await interview(page,'60대');
  await hit('질문 근거 찾기');
  const panel=page.getByLabel('문헌 검토');
  await expect(panel).toContainText('연령 조건과 맞지 않습니다');
  await expect(panel.getByRole('link')).toHaveCount(0);
  await fill('면담 답변','무릎이 아파요');
  await expect(panel).toHaveCount(0);
  await expect(field('면담 답변')).toHaveValue('무릎이 아파요');
  await hit('답변 기록');
  await expect(page.getByRole('button',{name:'질문 근거 찾기'})).toHaveCount(0);
});

test('문헌 요청을 중단한 뒤 재검색하고 기한이 지나면 근거를 제거한다',async({page})=>{
  const {hit}=actions(page);
  await interview(page);
  const panel=page.getByLabel('문헌 검토');
  let release!:()=>void;
  const pending=new Promise<void>(resolve=>{release=resolve;});
  await page.route('**'+path,async route=>{await pending;await route.continue().catch(()=>{});},{times:1});
  const requested=page.waitForRequest('**'+path);
  await hit('질문 근거 찾기');
  await requested;
  await hit('검색 중단');
  release();
  await expect(panel).toContainText('중단했습니다');
  await expect(page.getByRole('button',{name:'근거 닫기'})).toBeFocused();
  await hit('근거 다시 찾기');
  await expect(panel.getByRole('link')).toBeVisible();
  await page.clock.setFixedTime(new Date('2027-03-19T01:00:00Z'));
  await expect(panel).toContainText('기한이 지났습니다');
  await expect(panel.getByRole('link')).toHaveCount(0);
});

test('질문 수정 후 이전 결과와 변조된 대상를 모두 버린다',async({page})=>{
  const {hit,fill,field}=actions(page);
  await page.clock.setFixedTime(clock);
  await page.goto('/');
  await hit('항목별로 입력');
  await fill('오늘 해결할 질문',question);
  await hit('질문 근거 찾기');
  const panel=page.getByLabel('문헌 검토');
  await expect(panel.getByRole('link')).toBeVisible();
  await fill('오늘 해결할 질문','WHO 성인 고강도 유산소 활동 시간은 몇 분인가요?');
  await expect(panel).toHaveCount(0);
  await page.route('**'+path,async route=>{
    const library=await (await route.fetch()).json();
    library.rows.find((r:{id:string})=>r.id==='who-vigorous').population='바뀐 대상';
    await route.fulfill({json:library});
  });
  await hit('질문 근거 찾기');
  await expect(panel).toContainText('일치하지 않습니다');
  await expect(panel.getByRole('link')).toHaveCount(0);
  await expect(field('오늘 해결할 질문')).toHaveValue(/고강도/);
});

test('서술형 제한과 비공개 원문을 일반 자료로 해석하지 않는다',()=>{
  const draft=newVisit('2026-12-27');
  draft.question=question;
  expect(lookupContext(draft,'30대',[])).toContain('30대');
  expect(lookupContext(draft,'',['운동은 안 할래요'])).toBeUndefined();
  expect(lookupContext(draft,'',['별칭은 합성입니다'])).toBeUndefined();
  draft.member.restrictions.value='걷기 제한';
  expect(lookupContext(draft,'',[])).toBeUndefined();
});

test('행동별 시간 변경과 보류가 즉시 대조에 반영된다',async({page},info)=>{
  const {hit,field,fill}=actions(page);
  await page.goto('/');
  await hit('항목별로 입력');
  await hit('정보·측정');
  await page.getByText('활동·경험·실천 여건',{exact:true}).click();
  await fill('가능 시간 (분)','10');
  await hit('행동 선택');
  await hit('운동 행동 직접 추가');
  await field('비교할 운동 카드').selectOption('walk');
  await fill('행동에 드는 시간 (분)','13');
  const panel=page.locator('.visit-action-check');
  await expect(panel).toHaveAttribute('data-state','conflict');
  await expect(panel.locator('summary')).toContainText('3분 부족');
  await panel.locator('summary').click();
  await expect(panel).toContainText('운동 제한 미확인');
  await page.screenshot({path:info.outputPath('time.png')});
  await fill('행동에 드는 시간 (분)','5');
  await expect(panel).not.toContainText('3분 부족');
  await expect(panel.locator('summary')).toContainText('후보 5분');
  await hit('이 행동 보류');
  await expect(panel).toHaveCount(0);
});

test('같은 지침에 포함되더라도 기본 정보와 질문·추가 답변의 연령이 다르면 대조를 보류한다',async({page})=>{
  const {hit,field,fill}=actions(page);
  await page.clock.setFixedTime(clock);
  await page.goto('/');
  await hit('상담 시작');
  await field('연령대 (참고용)').selectOption('30대');
  await hit('면담 시작');
  await fill('면담 답변',question.replace('성인','59세 성인'));
  await hit('답변 기록');
  await hit('질문 근거 찾기');
  const panel=page.getByLabel('문헌 검토');
  await expect(panel).toContainText('서로 다릅니다');
  await expect(panel.getByRole('link')).toHaveCount(0);
  await hit('기본 정보 수정');
  await fill('나이 (선택)','59');
  await hit('면담으로 돌아가기');
  await hit('질문 근거 찾기');
  await expect(panel.getByRole('link')).toBeVisible();
  await fill('면담 답변','저는 35세에요');
  await hit('답변 기록');
  await hit('질문 근거 찾기');
  await expect(panel).toContainText('서로 다릅니다');
  await expect(panel.getByRole('link')).toHaveCount(0);
});

test('같은 내담자의 이어가기를 취소해도 연령대 대조를 유지한다',async({page})=>{
  const {hit,field}=actions(page);
  await interview(page,'60대');
  await hit('여기까지 정리');
  await field('방문 이유 선택').selectOption('생활 속 활동 방법');
  await field('반영 · 회원용 질문').check();
  await hit('선택한 내용 반영');
  await hit('오늘 질문');
  await hit('면담 이어가기');
  await hit('면담 더보기');
  page.once('dialog',dialog=>dialog.accept());
  await hit('면담 버리기');
  await hit('오늘 질문');
  await hit('질문 근거 찾기');
  await expect(page.getByLabel('문헌 검토')).toContainText('연령 조건과 맞지 않습니다');
});

test('같은 면담에서 메모로 전환해도 참고 연령대와 맞지 않는 설명을 제안하지 않는다',async({page})=>{
  const {hit,field,fill}=actions(page);
  await page.clock.setFixedTime(clock);
  await page.goto('/');
  await hit('상담 시작');
  await field('연령대 (참고용)').selectOption('60대');
  await hit('면담 시작');
  await hit('여기까지 정리');
  await hit('변경 없이 직접 작성');
  await hit('회원의 말로 한 번에 입력');
  await fill('회원이 한 말','평소에 걷고 있어요. '+question);
  await hit('AI · 원문 인용 · 문헌 근거');
  await hit('이 질문의 근거 찾기');
  const panel=page.getByRole('dialog').getByLabel('문헌 검토');
  await expect(panel).toContainText('연령 조건과 맞지 않습니다');
  await expect(panel.locator('article')).toHaveCount(0);
});

test('메모에서 면담으로 이어가도 원문의 연령대 대조를 유지한다',async({page})=>{
  const {hit,fill}=actions(page);
  await page.clock.setFixedTime(clock);
  await page.goto('/');
  await hit('메모로 상담 시작');
  await fill('회원이 한 말','60대입니다. '+question);
  await page.getByRole('dialog').getByText('생활 속 활동 방법',{exact:true}).click();
  await hit('설명 안내만 작성');
  await hit('오늘 질문');
  await hit('면담 이어가기');
  await hit('질문 근거 찾기');
  const panel=page.getByLabel('문헌 검토');
  await expect(panel).toContainText('연령 조건과 맞지 않습니다');
  await expect(panel.locator('article')).toHaveCount(0);
});
