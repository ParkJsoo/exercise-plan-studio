import {expect,test} from '@playwright/test';
import {actions} from './browserTask';

const note='야간 근무가 잦습니다. 주말에 체육관을 이용할 수 있을까요?';
const topic='생활 속 활동 방법';
const explain='설명 안내만 작성';

for(const [width,height] of [[393,852],[810,1080],[1366,768]])test.describe(width+'px',()=>{
  test.use({viewport:{width,height},hasTouch:width<1000});
  test('메모 정리 실패 후 확인한 질문에서 설명으로 바로 이동해 검토하고 전달을 기록한다',async({page})=>{
    const {hit,button,fill,field,fits}=actions(page);
    await page.route('**/api/v1/consultation/wording',route=>route.fulfill({status:503}));
    await page.goto('/?view=tools');
    await hit('메모로 상담 시작');
    const dialog=page.getByRole('dialog');
    await fill('회원이 한 말',note);
    await expect(dialog.locator('footer')).toContainText('방문 이유를 선택하세요.');
    await expect(button(explain)).toBeDisabled();
    await expect(field('정리한 질문')).toHaveCount(0);
    await hit('AI · 원문 인용 · 문헌 근거');
    await hit('AI로 안내문 작성');
    await expect(dialog.getByText(/로컬 AI에 연결하지 못했습니다/)).toBeVisible();
    await expect(field('회원이 한 말')).toHaveValue(note);
    await dialog.getByRole('button',{name:topic}).click();
    const question='주말 체육관 이용 시간은 어디에서 확인하나요?';
    await field('회원용 질문').clear();
    await expect(dialog.locator('footer')).toContainText('회원용 질문에 적으세요.');
    await expect(button(explain)).toBeDisabled();
    await fill('회원용 질문',question);
    await expect(button(explain)).toBeInViewport({ratio:0.95});
    await hit(explain);
    const summary=field('오늘 상담의 요점');
    await expect(summary).toBeFocused();
    await expect(summary).toBeInViewport();
    await expect(page.getByRole('region',{name:'상담 검토 준비'})).toContainText(question);
    await summary.fill('주말에 이용할 수 있는 시설을 함께 찾았습니다.');
    await page.keyboard.press('Tab');
    const check=field('먼저 확인하거나 다시 상담할 내용');
    await expect(check).toBeFocused();
    await check.fill('체육관 안내 창구에서 주말 운영 시간을 확인하세요.');
    await fill('확인 상담자','합성 상담자');
    await hit('현재 상담 내용 검토');
    await expect(button('방문자 안내문 확정')).toBeDisabled();
    await hit('질문 기회 기록');
    await fill('방문자가 말한 내용·질문 기회 기록','합성 내부 기록');
    await hit('현재 상담 내용 검토');
    await page.getByRole('checkbox',{name:/상담자로서 요점/}).check();
    await hit('방문자 안내문 확정');
    const guide=field('방문자용 확정 안내문');
    await expect(guide).toContainText(question);
    await expect(guide).toContainText('체육관 안내 창구');
    await expect(guide).not.toContainText(/합성 내부 기록|야간 근무/);
    await hit('전달 기록으로 이동');
    await field('실제 전달 방식').selectOption('screen');
    await fill('전달 확인자','합성 전달자');
    await hit('실제 전달 확인 기록');
    await expect(button('안내문 1판 · 전달 확인')).toBeVisible();
    await fits();
  });
});

test('설명으로 옮긴 활동과 경험은 확인 전으로 남고 건강·제한이나 운동 합의를 대신하지 않는다',async({page})=>{
  const {button,field,fill,hit}=actions(page);
  await page.goto('/?view=tools');
  await hit('메모로 상담 시작');
  await fill('회원이 한 말','평소 산책. 작년 탁구. 주말에 이용할 체육관이 있나요? 확인: 체육관 운영일');
  await page.getByRole('dialog').getByRole('button',{name:topic}).click();
  await expect(button('활동 여건 확인하고 계속')).toBeVisible();
  await hit(explain);
  await expect(field('오늘 상담의 요점')).toHaveValue(/실천을 정하지 않았습니다/);
  await expect(field('먼저 확인하거나 다시 상담할 내용')).toHaveValue(/체육관 운영일/);
  await expect(field('방문자가 말한 내용·질문 기회 기록')).toHaveValue('');
  await hit('정보·측정');
  await expect(button('현재 불편 없음 확인')).toHaveAttribute('aria-pressed','false');
  await expect(button('운동 제한 없음 확인')).toHaveAttribute('aria-pressed','false');
  await page.getByText('활동·경험·실천 여건',{exact:true}).click();
  await expect(field('현재 활동 직접 기록')).toHaveValue('평소 산책');
  await expect(field('운동 경험 직접 기록')).toHaveValue('작년 탁구');
  await expect(page.getByRole('button',{name:/이 답변으로 활동 여건 확인/})).toBeEnabled();
  await hit('행동 선택');
  await expect(page.getByRole('article',{name:/행동 \d+ 편집/})).toHaveCount(0);
});

test('걷기 후보와 보류, 건강·정정 표현의 별도 확인 경로를 유지한다',async({page})=>{
  const {button,field,hit}=actions(page);
  await page.goto('/?view=tools');
  await hit('메모로 상담 시작');
  const memo=field('회원이 한 말');
  await memo.fill('37세 출근 전 운동 시작 문의. 평소 산책. 작년 탁구. 동네 공원, 18분 가능. 아침 식후 7분 걷고 싶어요.');
  await expect(button(explain)).toHaveCount(0);
  await expect(button('활동 여건 확인하고 걷기 후보 추가')).toBeVisible();
  await expect(field('정리한 질문')).toHaveValue('37세 출근 전 운동 시작 문의');
  await expect(field('회원용 질문')).toHaveValue('출근 전 운동을 어떻게 시작하면 좋을까요?');
  await memo.fill('회복 중인데 언제 운동을 시작할까요? 담당자 허용 범위 모름. 운동 보류.');
  await expect(button(explain)).toHaveCount(0);
  await expect(button('운동 보류 · 설명 초안 검토')).toBeVisible();
  for(const text of ['무릎 통증이 있는데 언제 운동을 시작할까요?', '걸을 시간은 정정할게요. 주말 운영 시간은 어떻게 되나요?']){
    await memo.fill(text);
    await expect(button(explain)).toHaveCount(0);
    await expect(page.getByRole('dialog').getByRole('alert')).toContainText('별도로 확인하세요');
  }
  await memo.fill(note);
  await expect(button(explain)).toBeVisible();
  await field('회원용 질문').fill('무릎 통증이 있어도 시작할 수 있나요?');
  await expect(button(explain)).toHaveCount(0);
});

for(const width of [390,1366])test(width+'px 보류 메모에서 확인 사항을 입력하거나 지워도 초점을 유지한다',async({page})=>{
  await page.setViewportSize({width,height:840});
  const {button,fill,field}=actions(page);
  await page.goto('/?view=tools');
  await button('메모로 상담 시작').click();
  await fill('회원이 한 말','회복 중인데 언제 운동을 시작할까요? 담당자 허용 범위 모름. 운동 보류.');
  const hold=button('운동 보류 · 설명 초안 검토');
  await expect(hold).toBeVisible();
  const check=field('정리한 안내문에 넣을 확인 사항');
  await check.click();
  await page.keyboard.type('west');
  await expect(check).toBeFocused();
  await expect(check).toHaveValue('west');
  await expect(hold).toHaveCount(0);
  await check.clear();
  await expect(check).toBeFocused();
  await expect(hold).toBeVisible();
});

test('응답 대기 중에는 설명으로 건너뛰지 않고 중단 후 수정한 질문을 유지한다',async({page})=>{
  const {button,fill,hit}=actions(page);
  const endpoint='**/api/v1/consultation/wording';
  let release!:()=>void;
  const response=new Promise<void>(resolve=>{release=resolve;});
  await page.route(endpoint,async route=>{
    await response;
    await route.fulfill({status:503});
  });
  await page.goto('/?view=tools');
  await hit('메모로 상담 시작');
  await fill('회원이 한 말',note);
  await page.getByRole('dialog').getByRole('button',{name:topic}).click();
  await hit('AI · 원문 인용 · 문헌 근거');
  try {
    await Promise.all([page.waitForRequest(endpoint),hit('AI로 안내문 작성')]);
    await expect(button(explain)).toBeDisabled();
    await hit('정리 중단');
    await expect(button(explain)).toBeEnabled();
    await fill('회원용 질문','체육관의 일요일 이용 조건은 무엇인가요?');
    await hit(explain);
  } finally {
    release();
  }
  await expect(page.getByRole('region',{name:'상담 검토 준비'})).toContainText('일요일 이용 조건');
  await expect(page.getByText(/로컬 AI에 연결하지 못했습니다/)).toHaveCount(0);
});
