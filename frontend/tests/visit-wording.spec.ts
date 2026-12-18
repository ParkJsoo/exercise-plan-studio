import {expect,test} from '@playwright/test';

const api='**/api/v1/consultation/wording';
const note='퇴근하면 공원은 어두워요. 점심에 회사 근처를 산책하면 어떨까요?';
const draft={evidence:'퇴근하면 공원은 어두워요',question:'회사 근처에서 산책하면 어떨까요?',
  summary:'퇴근할 때는 공원이 어두워 걱정되시는군요.',check:'점심에 산책할 시간이 있는지 확인해 보세요.',fallback:[]};

test.beforeEach(async({page})=>{
  await page.goto('/');
  await page.getByRole('button',{name:'메모로 상담 시작'}).click();
});

test('요점과 회원 안내를 따로 수정하고 설명 초안으로만 옮긴다',async({page})=>{
  let calls=0;
  await page.route(api,route=>{
    calls++;
    expect(route.request().postData()).toBe(note);
    return route.fulfill({json:{draft,model:'qwen3:8b-q4_K_M'}});
  });
  const dialog=page.getByRole('dialog');
  const memo=page.getByLabel('회원이 한 말',{exact:true});
  await memo.fill(note);
  expect(calls).toBe(0);
  await dialog.getByText('AI로 안내문 작성').click();
  await expect(dialog.getByText(draft.evidence,{exact:true})).toBeVisible();
  await expect(dialog.getByText('로컬 · Qwen3 8B')).toBeVisible();
  const explain=dialog.getByText('실천 미정 · 설명 안내 검토');
  await expect(explain).toBeDisabled();
  await dialog.getByText('생활 속 활동 방법',{exact:true}).click();
  await dialog.getByLabel('상담 요점',{exact:true}).fill('');
  await expect(explain).toBeDisabled();
  await dialog.getByLabel('상담 요점',{exact:true}).fill('점심에 산책할 수 있을지 궁금하시군요.');
  await expect(memo).toHaveJSProperty('readOnly',true);
  page.once('dialog',d=>d.dismiss());
  await dialog.getByText('기본 정리로 돌아가기').click();
  await explain.click();
  await expect(page.getByLabel('오늘 상담의 요점')).toHaveValue('점심에 산책할 수 있을지 궁금하시군요.');
  await expect(page.getByLabel('먼저 확인하거나 다시 상담할 내용')).toHaveValue(draft.check);
  await expect(page.getByLabel('방문자가 말한 내용·질문 기회 기록')).toHaveValue('');
  await expect(page.getByLabel('확인 상담자',{exact:true})).toHaveValue('');
  await page.getByText('현재 상담 내용 검토').click();
  await expect(page.getByText('이해·질문 기회 확인 기록 필요')).toBeVisible();
  expect(calls).toBe(1);
});

test('실패·재시도·원문 교체 뒤 오래된 결과를 채택하지 않는다',async({page})=>{
  const dialog=page.getByRole('dialog');
  const memo=page.getByLabel('회원이 한 말',{exact:true});
  await memo.fill(note);
  await page.route(api,r=>r.fulfill({status:503}),{times:1});
  await dialog.getByText('AI로 안내문 작성').click();
  await expect(dialog.getByText(/연결하지 못했습니다/)).toBeVisible();
  await expect(memo).toHaveValue(note);
  let resume!:()=>void;
  const wait=new Promise<void>(resolve=>{resume=resolve;});
  await page.route(api,async r=>{await wait;await r.fulfill({json:{draft}});});
  const start=page.waitForRequest(api);
  await dialog.getByText('AI로 안내문 작성').click();
  await start;
  await memo.fill('다른 내용');
  resume();
  await expect(dialog.getByText('AI로 안내문 작성')).toBeEnabled();
  await expect(dialog.getByText('회원용 안내문 초안')).toHaveCount(0);
  await dialog.getByText('AI로 안내문 작성').click();
  await expect(dialog.getByText(/연결하지 못했습니다/)).toBeVisible();
  await expect(memo).toHaveValue('다른 내용');
});

test('확인용 문구는 운동 제한이나 실천을 자동 확정하지 않는다',async({page})=>{
  const dialog=page.getByRole('dialog');
  await page.route(api,r=>r.fulfill({json:{draft:{...draft,fallback:['check']}}}));
  await page.getByLabel('회원이 한 말',{exact:true}).fill(note+' 발목 통증. 걷기 5분 희망.');
  await dialog.getByText('AI로 안내문 작성').click();
  await expect(dialog.getByText('기본 문구')).toBeVisible();
  await dialog.getByText('운동 시작',{exact:true}).click();
  await dialog.getByText('문장 반영 후 여건·실천 검토').click();
  await expect(page.getByText('미확인 항목 있음')).toBeVisible();
  await expect(page.getByLabel('오늘 해결할 질문')).toHaveValue(draft.question);
});

const quote={evidence:'수영 강습은 50분',question:'운동 일지에는 몇 분으로 써요?',
  summary:'“수영 강습은 50분인데 움직인 건 25분이에요.”',check:'일지의 시간 기준을 확인하세요.',
  sourceQuote:true,fallback:['summary','question','check']};
const account=quote.summary.slice(1,-1)+' '+quote.question;

test('질문과 수치가 있는 인용은 검토 후에만 옮기고 편집 시 확인을 해제한다',async({page})=>{
  await page.route(api,r=>r.fulfill({json:{draft:quote}}));
  const dialog=page.getByRole('dialog');
  await dialog.getByLabel('회원이 한 말',{exact:true}).fill(account);
  await dialog.getByText('AI로 안내문 작성').click();
  await expect(dialog.getByText('원문 인용')).toBeVisible();
  await dialog.getByText('현재 운동 조절',{exact:true}).click();
  const explain=dialog.getByText('실천 미정 · 설명 안내 검토');
  const details=dialog.getByText('문장 반영 후 여건·실천 검토');
  const confirm=dialog.getByRole('checkbox',{name:/회원에게 보여 줄/});
  await expect(explain).toBeDisabled();
  await expect(details).toBeDisabled();
  await confirm.check();
  await expect(details).toBeEnabled();
  await dialog.getByLabel('먼저 확인할 내용').fill('운동 일지의 시간 기준을 확인하세요.');
  await expect(confirm).not.toBeChecked();
  await expect(explain).toBeDisabled();
  await confirm.check();
  await explain.click();
  await expect(page.getByLabel('오늘 상담의 요점')).toHaveValue(quote.summary);
  await expect(page.getByLabel('오늘 해결할 질문')).toHaveValue(quote.question);
});

test('숫자를 바꾸거나 앞부분을 잘라낸 인용과 생성 수치는 거부하고 메모를 보존한다',async({page})=>{
  const dialog=page.getByRole('dialog');
  const memo=dialog.getByLabel('회원이 한 말',{exact:true});
  await memo.fill(account);
  for(const patch of [{summary:quote.summary.replace('25','35')},{summary:'“움직인 건 25분이에요.”'},
    {question:'몇 분으로 써요?'},{sourceQuote:undefined},{check:'걷기 20분을 해보세요.'}]){
    await page.route(api,r=>r.fulfill({json:{draft:{...quote,...patch}}}),{times:1});
    await dialog.getByText('AI로 안내문 작성').click();
    await expect(dialog.getByText(/연결하지 못했습니다/)).toBeVisible();
    await expect(memo).toHaveValue(account);
    await expect(dialog.getByText('회원용 안내문 초안')).toHaveCount(0);
  }
});

test('소수점을 인용 경계로 바꾸어 수치를 잘라내지 않는다',async({page})=>{
  const dialog=page.getByRole('dialog');
  const memo='오늘은 2.5km 걸어도 될까요?';
  await page.route(api,r=>r.fulfill({json:{draft:{...quote,evidence:'오늘은',summary:'“오늘은 2.”',question:'5km 걸어도 될까요?'}}}));
  await dialog.getByLabel('회원이 한 말',{exact:true}).fill(memo);
  await dialog.getByText('AI로 안내문 작성').click();
  await expect(dialog.getByText(/연결하지 못했습니다/)).toBeVisible();
  await expect(dialog.getByLabel('회원이 한 말',{exact:true})).toHaveValue(memo);
});
