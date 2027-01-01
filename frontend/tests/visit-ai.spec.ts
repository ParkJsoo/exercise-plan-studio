import {expect,test} from '@playwright/test';
import {combineInterview} from '../src/studio/visit/localInterview';

const note='48세 야근. 퇴근 후 걷기 시작 고민. 출근길 계단 이용. 예전엔 수영. 점심 직후 15분 여유. 8분 걷고 싶음.';
const quotes={question:'걷기 시작 고민',age:'48세',activity:'출근길 계단 이용',experience:'수영',minutes:'15분',
  walkMinutes:'8분',when:'점심 직후',place:'공원',check:'운동 허가',status:'selected'};
const api='**/api/v1/consultation/excerpts';

test('원문과 일치하는 후보만 추가하고 미확인 상태를 보존한다',()=>{
  const {values}=combineInterview(note,quotes);
  expect(values).toMatchObject({question:'퇴근 후 걷기 시작 고민',age:'48',minutes:'15',walkMinutes:'8'});
  expect(values.when).toBeUndefined();
  expect(values.place).toBeUndefined();
  expect(values.check).toBeUndefined();
  expect(values).not.toHaveProperty('status');
  for(const suffix of [' 걷기 금지',' 5분만',' 5분으로 변경',' 운동 제한 있음',' 오늘만',' 보류',' 10분 가능']){
    expect(combineInterview(note+suffix,quotes).values.walkMinutes,suffix).toBeUndefined();
  }
  expect(combineInterview('비공개 메모 '+note,quotes).added).toEqual([]);
  expect(combineInterview(note,{age:'8',minutes:'5분',walkMinutes:'15분'}).added).toEqual([]);
});

test.beforeEach(async({page})=>{
  await page.goto('/?view=tools');
  await page.getByRole('button',{name:'항목별로 입력'}).click();
  await page.getByRole('button',{name:/회원의 말로 한 번에 입력/}).click();
});

test('명시적으로 요청한 뒤 대조하고 직접 수정할 수 있다',async({page})=>{
  let calls=0;
  await page.route(api,async route=>{
    calls++;
    expect(route.request().postData()).toBe(note);
    await route.fulfill({json:{quotes}});
  });
  await page.getByLabel('회원이 한 말',{exact:true}).fill(note);
  expect(calls).toBe(0);
  await page.getByRole('button',{name:'AI · 원문 인용 · 문헌 근거'}).click();
  await page.getByRole('button',{name:'로컬 AI로 정리'}).click();
  await expect(page.getByText('상담 요점 초안')).toBeVisible();
  await expect(page.getByLabel('정리한 가능 시간 (분)')).toHaveValue('15');
  await page.getByLabel('정리한 가능 시간 (분)').fill('12');
  await expect(page.getByLabel('회원이 한 말',{exact:true})).toHaveJSProperty('readOnly',true);
  await expect(page.getByLabel('정리한 가능 시간 (분)')).toHaveValue('12');
  expect(calls).toBe(1);
});

test('연결 실패 후 재시도하거나 원문을 바꿔 늦은 응답을 무시한다',async({page})=>{
  await page.route(api,route=>route.fulfill({status:503}),{times:1});
  const memo=page.getByLabel('회원이 한 말',{exact:true});
  await memo.fill(note);
  await memo.press('Control+Enter');
  await expect(page.getByText(/로컬 AI에 연결하지/)).toBeVisible();
  await expect(memo).toHaveValue(note);
  let resume!:()=>void;
  const next=new Promise<void>(r=>{resume=r;});
  await page.route(api,async route=>{await next;await route.fulfill({json:{quotes}});});
  const started=page.waitForRequest(api);
  await page.getByRole('button',{name:'로컬 AI로 정리'}).click();
  await started;
  await memo.fill('운동 시작?');
  resume();
  await expect(page.getByRole('button',{name:'로컬 AI로 정리'})).toBeEnabled();
  await expect(page.getByLabel('정리한 질문')).toHaveValue('운동 시작?');
  await expect(page.getByLabel('정리한 가능 시간 (분)')).toHaveValue('');
});

test('정정·상충·부정과 사번을 인용 후보에서 제외한다',()=>{
  for(const [text,raw] of [
    ['48세 아님',{age:'48세'}],
    ['요즘 수영 못해요. 작년 탁구.',{activity:'수영'}],
    ['작년 주말 수영',{activity:'수영'}],
    ['퇴근 직후 걷기 10분 희망 / 시작: 아침 직후',{when:'퇴근 직후'}],
    ['15분 가능 / 가능한 시간: 7분',{minutes:'15분'}],
    ['10분 여유 / 7분만',{minutes:'10분'}],
    ['야근 걷기 고민, 사번 12345',{question:'걷기 고민'}],
  ] as const){
    expect(combineInterview(text,raw).added,text).toEqual([]);
  }
});

test('퇴근 걷기 고민은 현재 활동과 상충하지 않는다',()=>{
  const text='퇴근 버스 걱정 걷기 시작 고민. 평소 출근일 두 정거장 걸음.';
  expect(combineInterview(text,{question:'걷기 시작 고민'}).values.activity).toBe('평소 출근일 두 정거장 걸음');
});

test('활동 시기와 제한 문구, 서로 다른 시작 시점을 구분한다',()=>{
  const limit='52세인데 운동 시작 고민. 지난달까진 탁구. 요즘 수영 못해요. 걷기 금지.';
  expect(combineInterview(limit,{activity:'탁구',experience:'수영 못해요',question:'걷기 금지'}).added).toEqual([]);
  expect(combineInterview(note,{...quotes,when:'퇴근 후'}).values.when).toBeUndefined();
  const desire='저녁 식후 아파트 공원에서 15분 걷고 싶어요. 여유는 20분. 예전에 등산했어요.';
  const input={place:'아파트 공원',minutes:'20',when:'저녁 식후',walkMinutes:'15'};
  expect(combineInterview(desire,input).values).toMatchObject({minutes:'20',walkMinutes:'15',when:'저녁 식후'});
  expect(combineInterview('작년에는 여유가 20분. 저녁 식후 아파트 공원에서 15분 걷고 싶어요.',input).values.minutes).toBeUndefined();
  expect(combineInterview(desire+' 걷기 금지',input).values.walkMinutes).toBeUndefined();
});
