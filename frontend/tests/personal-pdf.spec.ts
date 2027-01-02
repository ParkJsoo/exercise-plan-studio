import {expect, test, type Page} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {PDFDocument} from 'pdf-lib';
import {makeExercise} from '../src/studio/plan/catalog';
import {cues} from '../src/studio/personal/exerciseText';

test('이전 개인 계획의 기본 맨몸 안내만 바꾸고 별도로 적은 부하 조건을 보존한다',()=>{
  const squat=makeExercise('squat');
  squat.load='가벼운 부하로 동작을 확인한 뒤 목표 반복을 정확한 형태로 수행할 부하를 전문가가 선택합니다. 첫 세션 반응을 보고 조정합니다.';
  expect(cues(squat)).toContain('맨몸 운동 · 추가 중량 없음');
  squat.load+=' 별도 제한 있음';
  expect(cues(squat)).toContain(squat.load);
});

async function openPlan(page:Page){
  const button=(name:string)=>page.getByRole('button',{name,exact:true});
  const click=(name:string)=>button(name).click();
  await page.goto('/');
  for(const choice of ['운동계획 상담 바로 시작','근력 키우기','규칙적인 운동','집','45분','맨몸 운동 경험',
    '주 2회','월','금','요일 확인','장비 없음','내 계획 만들기'])await click(choice);
  await page.getByLabel('만 나이').fill('43');
  await page.getByLabel('둘 다 없어요').check();
  await click('일주일 계획 받기');
  const ask=async(text:string)=>{
    await page.getByLabel('운동계획 질문').fill(text);
    await click('묻기');
  };
  return {button,click,ask};
}

test('직접 입력한 분량과 휴식을 다시 확인하고 거절 시 적용하거나 출력하지 않는다',async({page})=>{
  const {click,ask,button}=await openPlan(page);
  const row=page.getByRole('region',{name:'선택한 회차'});
  const confirm=async(name:string,accept=false)=>{
    const dialog=page.waitForEvent('dialog');
    const action=click(name);
    const prompt=await dialog;
    const message=prompt.message();
    if(accept)await prompt.accept();else await prompt.dismiss();
    await action;
    return message;
  };
  for(const text of ['스쿼트 휴식 1초, 스쿼트 40세트','스쿼트를 200회로 바꿔 줘','스쿼트 휴식 1초로 바꿔 줘']){
    await ask(text);
    await expect(page.getByText(/개인 계획 편집 범위/)).toBeVisible();
    await expect(button('이대로 적용')).toHaveCount(0);
    await expect(page.getByLabel('운동계획 질문')).toHaveValue(text);
    await expect(row).toContainText('2세트 × 6회 · 휴식 60초');
  }
  await ask('스쿼트 휴식 45초로 바꿔 줘');
  expect(await confirm('이대로 적용',true)).toContain('휴식 45초');
  await expect(row).toContainText('휴식 45초');
  const downloads:string[]=[];
  page.on('download',file=>downloads.push(file.suggestedFilename()));
  expect(await confirm('내 계획 PDF 받기')).toContain('휴식 45초');
  await click('변경 되돌리기');
  await ask('무릎이 아파요');
  await expect(button('내 계획 PDF 받기')).toHaveCount(0);
  expect(downloads).toEqual([]);
});

test('PDF 글꼴 오류 후 재시도하며 계획 변경 시 진행 중인 다운로드를 폐기한다',async({page})=>{
  const {click,ask,button}=await openPlan(page);
  const fonts='**/Pretendard-*.ttf';
  await page.route(fonts,route=>route.abort());
  await click('내 계획 PDF 받기');
  await expect(page.getByText(/PDF를 만들지 못했어요/)).toBeVisible();
  await page.unroute(fonts);
  const downloads:string[]=[];
  page.on('download',file=>downloads.push(file.suggestedFilename()));
  // Let the cancelled font promises resolve after applying a change.
  await page.evaluate(()=>{
    const original=window.fetch;
    window.fetch=async(input,init)=>{
      if(!String(input).endsWith('.ttf'))return original(input,init);
      document.body.dataset.font='waiting';
      await new Promise<void>(resolve=>window.addEventListener('resume-font',()=>resolve(),{once:true}));
      return original(input,init);
    };
    window.addEventListener('resume-font',()=>{window.fetch=original;},{once:true});
  });
  await click('내 계획 PDF 받기');
  await expect(page.locator('body')).toHaveAttribute('data-font','waiting');
  await expect(button('PDF 만드는 중…')).toBeDisabled();
  await ask('스쿼트 1세트로 바꿔 줘');
  await click('이대로 적용');
  await page.evaluate(()=>window.dispatchEvent(new Event('resume-font')));
  const received=page.waitForEvent('download');
  await click('내 계획 PDF 받기');
  const file=await received;
  expect(file.suggestedFilename().normalize('NFC')).toMatch(/^내운동계획_\d{4}-\d\d-\d\d\.pdf$/);
  const pdf=await PDFDocument.load(await readFile(await file.path()));
  expect(pdf.getTitle()).toBe('내 일주일 운동계획');
  expect(pdf.getPageCount()).toBe(2);
  expect(downloads).toHaveLength(1);
});

test('비교 중 현기증을 알리면 수정·저장·PDF와 상담 복귀 후 계획 재개를 막는다',async({page})=>{
  const {ask,button,click}=await openPlan(page);
  await ask('10분으로 줄여 줘');
  await click('대안 비교 열기');
  await ask('운동 중 현기증이 나요');
  await expect(page.getByRole('alert')).toContainText('보류');
  for(const name of ['이대로 적용','대안 1 적용','계획 저장','내 계획 PDF 받기'])await expect(button(name)).toHaveCount(0);
  page.once('dialog',dialog=>dialog.accept());
  await click('상담으로 돌아가기');
  await expect(page.getByRole('log')).toContainText('보류');
  await expect(button('내 계획 만들기')).toHaveCount(0);
});
