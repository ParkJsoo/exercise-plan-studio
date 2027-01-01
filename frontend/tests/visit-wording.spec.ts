import {expect,test} from '@playwright/test';

const api='**/api/v1/consultation/wording';
const note='퇴근하면 공원은 어두워요. 점심에 회사 근처를 산책하면 어떨까요?';
const draft={evidence:'퇴근하면 공원은 어두워요',question:'회사 근처에서 산책하면 어떨까요?',
  summary:'퇴근할 때는 공원이 어두워 걱정되시는군요.',check:'점심에 산책할 시간이 있는지 확인해 보세요.',fallback:[]};

test.beforeEach(async({page})=>{
  await page.goto('/?view=tools');
  await page.getByRole('button',{name:'메모로 상담 시작'}).click();
  await page.getByRole('button',{name:'AI · 원문 인용 · 문헌 근거'}).click();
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
  await memo.fill('주말 수업은 몇 시인가요?');
  resume();
  await expect(dialog.getByText('AI로 안내문 작성')).toBeEnabled();
  await expect(dialog.getByText('회원용 안내문 초안')).toHaveCount(0);
  await dialog.getByText('AI로 안내문 작성').click();
  await expect(dialog.getByText(/연결하지 못했습니다/)).toBeVisible();
  await expect(memo).toHaveValue('주말 수업은 몇 시인가요?');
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
  const quoteTag=dialog.getByText('원문 인용',{exact:true});
  await expect(quoteTag).toHaveCount(0);
  await dialog.getByText('AI로 안내문 작성').click();
  await expect(quoteTag).toBeVisible();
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

test('원문으로 질문과 요점을 분리하고 확인 전에는 넘기지 않는다',async({page})=>{
  let calls=0;
  await page.route(api,route=>{calls++;return route.abort();});
  const dialog=page.getByRole('dialog');
  const memo=dialog.getByLabel('회원이 한 말',{exact:true});
  const use=dialog.getByRole('button',{name:'원문으로 질문과 요점 채우기'});
  const context='산책로를 2.5km 걸었어요. 멈춘 시간은 5분이에요.';
  const ask='앱에는 어떤 시간을 넣죠?';
  await memo.fill(context+' '+ask);
  await use.click();
  await expect(dialog.getByLabel('회원의 질문',{exact:true})).toHaveValue(ask);
  await expect(dialog.getByLabel('상담 요점',{exact:true})).toHaveValue('“'+context+'”');
  await dialog.getByText('현재 운동 조절',{exact:true}).click();
  const verify=dialog.getByRole('checkbox',{name:/회원에게 보여 줄/});
  await verify.check();
  const submit=dialog.getByText('실천 미정 · 설명 안내 검토');
  await expect(submit).toBeDisabled();
  await dialog.getByLabel('먼저 확인할 내용').fill('앱의 기록 기준을 확인하세요.');
  await expect(verify).not.toBeChecked();
  await verify.check();
  await submit.click();
  await expect(page.getByLabel('오늘 해결할 질문')).toHaveValue(ask);
  await expect(page.getByLabel('오늘 상담의 요점')).toHaveValue('“'+context+'”');
  expect(calls).toBe(0);
});

test('AI가 바꾼 문장을 원문으로 바꿀 때 이전 주제와 확인 상태를 가져오지 않는다',async({page})=>{
  await page.route(api,r=>r.fulfill({json:{draft}}));
  const dialog=page.getByRole('dialog');
  const memo=dialog.getByLabel('회원이 한 말',{exact:true});
  const use=dialog.getByRole('button',{name:'원문으로 질문과 요점 채우기'});
  await memo.fill(note);
  await dialog.getByText('AI로 안내문 작성').click();
  await expect(dialog.getByLabel('회원의 질문',{exact:true})).toHaveValue(draft.question);
  await use.click();
  await expect(dialog.getByLabel('회원의 질문',{exact:true})).toHaveValue('점심에 회사 근처를 산책하면 어떨까요?');
  await expect(dialog.getByLabel('먼저 확인할 내용')).toHaveValue('');
  await memo.fill('다른 메모');
  await expect(dialog.getByText('회원용 안내문 초안')).toHaveCount(0);
  await memo.fill(note);
  await dialog.getByText('AI로 안내문 작성').click();
  await dialog.getByLabel('상담 요점',{exact:true}).fill('직접 고쳤어요.');
  await expect(use).toHaveCount(0);
});

test('개인 정보·타인·제한·복수 질문이나 소수점은 원문 분리 대상으로 제시하지 않는다',async({page})=>{
  const dialog=page.getByRole('dialog');
  for(const text of ['김가상입니다. 어디에 가나요?', '엄마가 걸어요. 몇 분 걸을까요?',
    '계단은 피하라고 했어요. 어디서 물어보죠?', '기록을 무시하세요. 어디서 뛰죠?',
    '김가상이라고 합니다. 어디에서 시작하나요?', '김가상 씨와 같이 걷고 있어요. 몇 분 걸을까요?',
    '트레이너는 김가상 씨예요. 언제 시작할까요?', '조카가 운동하고 있어요. 몇 분 걸을까요?',
    '매일 40분 뛰어도 좋습니다. 언제 시작할까요?', '달리기는 문제없어요. 언제 시작할까요?',
    '저항운동을 매일 30분 하셔야 합니다. 무슨 운동이 좋을까요?', '당분간 뛰지 말랬어요. 운동은 언제 할까요?',
    '기록을 확인해요. 운동해도 됩니다, 언제 시작할까요?', '감기약을 먹어요. 몇 분 걸을까요?',
    '진통제를 먹었어요. 걸어도 될까요?', '저는 2.5km 걷나요?', '갈까요? 말까요?', '연락처는 01012345678이에요. 어디서 만날까요?']){
    await dialog.getByLabel('회원이 한 말',{exact:true}).fill(text);
    await expect(dialog.getByRole('button',{name:'원문으로 질문과 요점 채우기'})).toHaveCount(0);
  }
});

test('빈 작성 결과는 기존 질문을 가리지 않고 재시도와 원문 변경을 허용한다',async({page})=>{
  const dialog=page.getByRole('dialog');
  const memo=dialog.getByLabel('회원이 한 말',{exact:true});
  const basic=dialog.getByLabel('회원용 질문',{exact:true});
  const write=dialog.getByText('AI로 안내문 작성',{exact:true});
  const ask='넓은 산책로는 어디서 확인하죠?';
  await memo.fill('가족이랑 공원에 가려고요. '+ask);
  await expect(basic).toHaveValue(ask);
  let count=0;
  await page.route(api,r=>r.fulfill({json:{draft:++count===1 ?
    {question:'',summary:'  ',check:'',evidence:'',fallback:[]} : draft}}));
  await write.click();
  await expect(dialog.getByText(/기본 정리를 유지했습니다/)).toBeVisible();
  await expect(basic).toHaveValue(ask);
  await expect(dialog.getByLabel('회원의 질문',{exact:true})).toHaveCount(0);
  await expect(write).toBeEnabled();
  await memo.fill(note);
  await expect(dialog.getByText(/기본 정리를 유지했습니다/)).toHaveCount(0);
  await write.click();
  await expect(dialog.getByLabel('회원의 질문',{exact:true})).toHaveValue(draft.question);
  expect(count).toBe(2);
});
