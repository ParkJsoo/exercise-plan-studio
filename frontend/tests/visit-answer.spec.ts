import {editVisit,finalizeVisit,newVisit,reviewVisit} from '../src/studio/visitModel';
import {edition} from '../src/studio/plan/references';
import {decodeVisit} from '../src/studio/visitStorage';
import {expect,test} from '@playwright/test';

const question='WHO 성인 중강도 유산소 활동 시간은 몇 분인가요?';
const before='평소에 걷고 있어요. ';
const button='답변과 확인 방법 가져오기';

test.beforeEach(async({page})=>{
  await page.clock.setFixedTime(new Date('2026-12-19T00:00:00Z'));
  await page.goto('/?view=tools');
  await page.getByRole('button',{name:'메모로 상담 시작'}).click();
  await page.getByRole('button',{name:'AI · 원문 인용 · 문헌 근거'}).click();
});

test('지침은 선택하고 대조해야 설명 안내에 들어가며 검색용 표기는 제외한다',async({page})=>{
  const d=page.getByRole('dialog');
  const field=(name:string)=>d.getByLabel(name,{exact:true});
  await field('회원이 한 말').fill(before+question);
  await d.getByText('현재 운동 조절',{exact:true}).click();
  await d.getByText('이 질문의 근거 찾기').click();
  await expect(field('상담 요점')).toHaveCount(0);
  await d.getByText(button).click();
  await expect(field('회원의 질문')).toHaveValue(question);
  await expect(field('상담 요점')).toHaveValue(/일반 기준.*18~64세.*150~300분/);
  await expect(field('먼저 확인할 내용')).toHaveValue(/담당자/);
  const submit=d.getByText('실천 미정 · 설명 안내 검토');
  await expect(submit).toBeDisabled();
  await d.getByRole('checkbox').check();
  await submit.click();
  await expect(page.getByLabel('오늘 상담의 요점')).toHaveValue(/150~300분/);
  await expect(page.getByLabel('오늘 상담의 요점')).not.toHaveValue(/@v1|PDF|https/);
});

test('답변의 기준을 바꾸면 제안만 거두고 상담자의 문장은 보호한다',async({page})=>{
  const d=page.getByRole('dialog');
  const field=(name:string)=>d.getByLabel(name,{exact:true});
  const ask='라켓 반납 시간은 언제인가요?';
  const note='저녁에 배드민턴을 해요. '+ask;
  await field('회원이 한 말').fill(note);
  await d.getByText('운동 시작',{exact:true}).click();
  await d.getByText(button).click();
  await expect(field('상담 요점')).toHaveValue(/저녁에 배드민턴을 해요.*대여처/);
  await expect(field('먼저 확인할 내용')).toHaveValue(/대여 담당자/);
  await d.getByRole('checkbox').check();
  await field('먼저 확인할 내용').fill('접수처에 반납 마감 시간을 문의하세요.');
  await expect(d.getByRole('checkbox')).not.toBeChecked();
  await field('회원의 질문').fill('라켓은 어디서 빌리나요?');
  await expect(field('상담 요점')).not.toHaveValue(/대여처/);
  await expect(field('먼저 확인할 내용')).toHaveValue('접수처에 반납 마감 시간을 문의하세요.');
  await expect(field('회원이 한 말')).toHaveValue(note);
  await expect(d.getByText(button)).toHaveCount(0);
});

test('여러 요청과 제한, 철회, 내부 기록에는 답변을 붙이지 않는다',async({page})=>{
  const d=page.getByRole('dialog');
  const ask='장비 반납 시간은 언제인가요?';
  const memo=d.getByLabel('회원이 한 말',{exact:true});
  await memo.fill(ask);
  await expect(d.getByText(button)).toBeVisible();
  for(const text of [ask+' 어디에 맡기나요?', '운동 제한이 있어요. '+ask, '손이 저려요. '+ask,
    ask+' 더 궁금한 건 없어요.', '내부 기록. '+ask,'오늘 장비를 반납했어요.',
    '운동이 수면에 미치는 영향에 대한 연구 자료가 있나요?', '체육관 주차장에 빈자리가 있나요?', '수강료는 언제 돌려주나요?']){
    await memo.fill(text);
    await expect(d.getByText(button)).toHaveCount(0);
  }
});

for(const width of [1366,820,390]){
  test('쉬라는 지시나 증상이 있으면 설명 예시와 문헌 답변을 가져오지 않는다 '+width,async({page})=>{
    await page.setViewportSize({width,height:920});
    const d=page.getByRole('dialog');
    const memo=d.getByLabel('회원이 한 말',{exact:true});
    const restart='운동 재개 계획은 어떻게 세우나요?';
    for(const background of ['운동을 쉬랬어요.', '한 달간 뛰지 말랬어요.', '발목을 접질렀어요.', '팔이 시큰해요.']){
      await memo.fill(background+' '+restart);
      await expect(d.getByText(button)).toHaveCount(0);
      await expect(d.getByRole('alert')).toContainText('건강·제한');
      await memo.fill(background+' '+question);
      const panel=d.getByLabel('문헌 검토');
      await panel.getByText('이 질문의 근거 찾기').click();
      if(background.startsWith('한 달간')){
        await expect(panel.getByRole('status')).toContainText('조건이 여러');
        await expect(panel.locator('article')).toHaveCount(0);
      }else await expect(panel.getByRole('status')).toContainText(/관련 근거|원문이나 담당자/);
      await expect(d.getByText(button)).toHaveCount(0);
      await expect(memo).toHaveValue(background+' '+question);
    }
    for(const background of ['주말에 쉬었어요.', '운동에 시큰둥해졌어요.']){
      await memo.fill(background+' '+restart);
      await expect(d.getByText(button)).toBeVisible();
    }
  });
}

test('질문과 앞 문장의 연령 범위를 줄여서 문헌 답변을 제안하지 않는다',async({page})=>{
  const d=page.getByRole('dialog');
  const memo=d.getByLabel('회원이 한 말',{exact:true});
  const panel=d.getByLabel('문헌 검토');
  for(const age of ['50대 이상','만 15〜24세','만 15 또는 24세','20대 중반 이상','만 15 또는 18~24세']){
    for(const text of [age+'의 WHO 중강도 유산소 권장량은 얼마인가요?',age+' 대상입니다. '+question]){
      await memo.fill(text);
      await panel.getByText('이 질문의 근거 찾기').click();
      await expect(panel.getByRole('status')).toContainText(/연령 조건|조건이 여러/);
      await expect(panel.locator('article')).toHaveCount(0);
      await expect(d.getByText(button)).toHaveCount(0);
    }
  }
  await memo.fill('50대의 WHO 중강도 유산소 권장량은 얼마인가요?');
  await panel.getByText('이 질문의 근거 찾기').click();
  await expect(d.getByText(button)).toBeVisible();
});

test('검색 후 판본 기한이 지나면 미확인 문장을 넘기지 않는다',async({page})=>{
  const d=page.getByRole('dialog');
  await d.getByLabel('회원이 한 말',{exact:true}).fill(question);
  await d.getByText('현재 운동 조절',{exact:true}).click();
  await d.getByText('이 질문의 근거 찾기').click();
  await d.getByText(button).click();
  await d.getByRole('checkbox').check();
  await page.clock.setFixedTime(new Date('2027-03-19T00:00:00Z'));
  await d.getByText('실천 미정 · 설명 안내 검토').click();
  await expect(d.getByLabel('상담 요점',{exact:true})).toHaveValue('');
  await expect(d.getByRole('checkbox')).not.toBeChecked();
});

test('판본 지문이 다르면 문헌 문장을 제안하지 않는다',async({page})=>{
  await page.route('**/api/v1/consultation/library',async route=>{
    const lib=await (await route.fetch()).json();
    lib.snapshot.registry_sha256='mismatch';
    await route.fulfill({json:lib});
  });
  const d=page.getByRole('dialog');
  await d.getByLabel('회원이 한 말',{exact:true}).fill(question);
  await d.getByText('이 질문의 근거 찾기').click();
  await expect(d.getByText(/등록된 판본과 일치하지 않습니다/)).toBeVisible();
  await expect(d.locator('article')).toHaveCount(0);
  await expect(d.getByText(button)).toHaveCount(0);
});

test('저장 후에 배경을 보완해도 확정 시 지침의 기한과 대상 조건을 다시 검사한다',()=>{
  const now=new Date('2026-12-19T00:00:00Z');
  const later=new Date('2027-03-19T00:00:00Z');
  const draft=editVisit(newVisit('2026-12-19'),d=>{
    d.fromMemo=true;
    d.question=question;
    d.summary=edition.rows.find(row=>row.id==='who-moderate')!.sentence.split(' [')[0];
    d.reason='현재 운동 조절';
    d.nextCheck='현재 활동량을 확인하세요.';
    d.teachBack='질문 기회를 드림';
    d.professional='합성 상담자';
  });
  const saved=decodeVisit({version:1,draft,entries:[],handoffAt:null},draft.id);
  const updated=editVisit(saved.draft,d=>{d.summary+=' 평일에는 걷고 있어요.';});
  expect(updated.guideline?.digest).toBe(edition.digest);
  const review=reviewVisit(updated,now);
  expect(finalizeVisit(updated,review,now).kind).toBe('explanation');
  expect(()=>finalizeVisit(updated,review,later)).toThrow();
  const noSymptoms=editVisit(updated,d=>{
    d.member.health={status:'confirmed',value:'현재 불편 없음',source:'회원 면담',confirmedAt:d.date};
    d.member.restrictions.status='not_applicable';
  });
  expect(finalizeVisit(noSymptoms,reviewVisit(noSymptoms,now),now).kind).toBe('explanation');
  for(const status of ['not_applicable','unknown'] as const){
    const limited=editVisit(noSymptoms,d=>{d.member.restrictions.status=status;d.member.restrictions.value='뛰기 금지';});
    expect(reviewVisit(limited,now).findings).toContainEqual(expect.objectContaining({title:'일반 지침 다시 확인',blocking:true}));
  }
  const child=editVisit(updated,d=>{d.member.age=15;});
  expect(reviewVisit(child,now).findings).toContainEqual(expect.objectContaining({title:'일반 지침 다시 확인',blocking:true}));
  const manual=editVisit(child,d=>{d.summary='평일에는 걷고 있어요.';});
  expect(manual.guideline).toBeUndefined();
  expect(finalizeVisit(manual,reviewVisit(manual,later),later).kind).toBe('explanation');
});

test('메모 직접 검색도 앞 문장의 단위를 보존하고 세트 사이 휴식을 주간 세트 수와 구분한다',async({page})=>{
  const dialog=page.getByRole('dialog');
  const memo=dialog.getByLabel('회원이 한 말',{exact:true});
  const panel=dialog.getByLabel('문헌 검토');
  const posts:string[]=[];
  page.on('request',request=>{if(request.method()==='POST')posts.push(request.url());});
  for(const prefix of ['하루 기준으로 볼게요. ','고강도 기준이에요. ','센 세기로만 봅니다. ']){
    await memo.fill(prefix+question);
    await panel.getByText('이 질문의 근거 찾기').click();
    await expect(panel.getByRole('status')).toContainText('조건이 여러');
    await expect(panel.locator('article')).toHaveCount(0);
    await expect(dialog.getByText(button)).toHaveCount(0);
  }
  await memo.fill('근육을 키울 때 세트 사이 숨 돌릴 시간을 어떻게 보나요?');
  await panel.getByText('이 질문의 근거 찾기').click();
  await expect(panel.locator('article')).toHaveCount(1);
  await expect(panel.locator('article')).toContainText('rt-rest-growth@v1');
  expect(posts).toEqual([]);
});

test('메모 직접 검색은 입력 구분자와 오타 수정 뒤에도 원문의 별도 조건을 검사한다',async({page})=>{
  const dialog=page.getByRole('dialog');
  const memo=dialog.getByLabel('회원이 한 말',{exact:true});
  const panel=dialog.getByLabel('문헌 검토');
  for(const prefix of ['평소에 걷고 있어요.\n','평소에 걷고 있어요, ','평소에 걷고 있어요 / ','질문: ']){
    await memo.fill(prefix+question+'\n');
    await panel.getByText('이 질문의 근거 찾기').click();
    await expect(panel.locator('article')).toContainText(['who-moderate@v1']);
  }
  const typo=question.replace('활동','활둥').replace('중강도','보통 세기');
  await memo.fill(typo);
  await dialog.getByLabel('회원용 질문',{exact:true}).fill(question.replace('중강도','보통 세기'));
  await panel.getByText('이 질문의 근거 찾기').click();
  await expect(panel.locator('article')).toContainText(['who-moderate@v1']);
  await dialog.getByLabel('회원용 질문',{exact:true}).fill(question.replace('중강도','고강도'));
  await panel.getByText('이 질문의 근거 찾기').click();
  await expect(panel.getByRole('status')).toContainText('조건이 여러');
  await expect(panel.locator('article')).toHaveCount(0);
});
