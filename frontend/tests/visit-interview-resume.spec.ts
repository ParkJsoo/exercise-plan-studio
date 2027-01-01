import {expect, test, type Dialog, type Page} from '@playwright/test';
import {unlock, vaultAccess, vaultKey} from '../src/studio/vault';
import {decodeVisit, visitPrefix} from '../src/studio/visitStorage';
import {actions} from './browserTask';
import {openStorage, storageAction, submitPassword, vaultPassword} from './vaultTask';

const firstDate='2026-12-11';
const note='이번 주에는 점프 운동 금지 안내를 받았어요.';
const pending='아직 기록하지 않은 추가 답변';

// Read only the encrypted copy, independently of the React state and visible history.
async function stored(page:Page) {
  const {header,visits}=await page.evaluate(({prefix,key})=>({
    header:localStorage.getItem(key),
    visits:Object.entries(localStorage).filter(([id])=>id.startsWith(prefix)),
  }),{prefix:visitPrefix,key:vaultKey});
  expect(header).toBeTruthy();
  expect(visits).toHaveLength(1);
  const [[id,token]]=visits;
  expect(token).toMatch(/^EPSL/);
  const storage={
    length:1,key:()=>id,getItem:(key:string)=>key===vaultKey?header:key===id?token:null,
  } as unknown as Storage;
  const db=vaultAccess(storage,await unlock(storage,vaultPassword,header));
  const {raw}=await db.read(id);
  expect(raw).not.toContain(note);
  expect(raw).not.toContain(pending);
  return {id,token,record:decodeVisit(JSON.parse(raw!),id.slice(visitPrefix.length))};
}

async function savePractice(page:Page) {
  const {button,field,fill,hit}=actions(page);
  await page.clock.setFixedTime(new Date(firstDate+'T11:00:00+09:00'));
  await page.goto('/?view=tools');
  await hit('항목별로 입력');
  await fill('오늘 해결할 질문','걷기는 어떻게 시작할까요?');
  await fill('방문 이유','운동 시작');
  if(await button('정보·측정').isVisible())await hit('정보·측정');
  await hit('회원 면담으로 바로 기록');
  await fill('나이 (선택)','43');
  await fill('가능 시간 (분)','20');
  for(const answer of ['산책','평지 보행 가능','집'])await hit(answer);
  await hit('이 답변으로 활동 여건 확인 · '+firstDate);
  await hit('현재 불편 없음 확인');
  await hit('운동 제한 없음 확인');
  await hit('항목별 출처와 상세 기록 열기');
  await fill('출처 · 불편·건강 상태','합성 건강 문답');
  await fill('출처 · 담당자 운동 제한','합성 제한 확인서');
  await field('이 장소에서 할 운동 추가').selectOption('walk');
  await fill('언제 시작할지','저녁 식사 후');
  await page.getByText('걷기 안내 문구 선택',{exact:true}).click();
  await hit('이 문구로 작성하기');
  await fill('행동에 드는 시간 (분)','7');
  await fill('현장 수행 확인','멈춰 쉬는 동작을 확인함');
  await hit('합의한 행동으로 선택하고 검토 준비');
  await fill('오늘 상담의 요점','저녁 식사 후 집에서 걷기로 했어요.');
  await fill('확인 상담자','합성 상담자');
  await fill('방문자가 말한 내용·질문 기회 기록','걷는 순서를 다시 설명함');
  await hit('현재 상담 내용 검토');
  await page.getByRole('checkbox',{name:/상담자로서 요점/}).check();
  await hit('방문자 안내문 확정');
  await expect(field('방문자용 확정 안내문')).toContainText('총 7분');
  await storageAction(page,'이 브라우저에 저장');
  await expect(page.getByRole('complementary',{name:'확정 후 작업 보관'})).toContainText('마지막 저장 이후 작업 변경 없음');
  const original=await stored(page);
  expect(original.record.entries).toHaveLength(1);
  expect(original.record.entries[0].final.kind).toBe('practice');
  expect(original.record.draft.member.health.status).toBe('confirmed');
  expect(original.record.draft.member.restrictions.status).toBe('not_applicable');
  return original;
}

async function reopen(page:Page) {
  const {hit,button}=actions(page);
  const leave=async(dialog:Dialog)=>{
    expect(dialog.type()).toBe('beforeunload');
    await dialog.accept();
  };
  page.on('dialog',leave);
  try {await page.reload();} finally {page.off('dialog',leave);}
  await hit('저장한 상담');
  await submitPassword(page);
  await page.getByRole('button',{name:/보관 번호 .* 열기/}).click();
  await hit('선택한 상담 열기');
  await expect(button('면담 이어가기')).toBeVisible();
}

for(const [width,height] of [[1366,860],[834,1112],[390,844]])test.describe(width+'px 저장한 상담 재개',()=>{
  test.use({viewport:{width,height},hasTouch:width<1000,
    isMobile:async({browserName},use)=>use(width<1000 && browserName!=='firefox')});
  test('재확인은 보관하고 잠금 중 유지한 면담 원문은 재시작 후 폐기하며 이전 실천판을 보호한다',async({page},info)=>{
    const {button,hit,field,fill,fits}=actions(page);
    const original=await savePractice(page);
    await page.clock.setFixedTime(new Date('2026-12-14T11:00:00+09:00'));
    await reopen(page);
    const edition=page.getByRole('button',{name:/^안내문 1판 ·/});
    await expect(edition).toBeVisible();
    await hit('면담 이어가기');
    await expect(page.locator('.guided-interview')).toBeVisible();
    await expect(edition).toBeHidden();
    const history=field('이전 상담 기록');
    for(const text of ['산책','평지 보행 가능','합성 건강 문답 · '+firstDate,'합성 제한 확인서 · '+firstDate])
      await expect(history).toContainText(text);
    await expect(history).toContainText(/20\s*분/);
    await expect(history.getByRole('button',{name:'가능 시간 다시 묻기'})).toBeVisible();
    await fits();
    await page.screenshot({path:info.outputPath('resumed-'+width+'.png'),fullPage:true});

    const safe=await stored(page);
    expect(safe.id).toBe(original.id);
    expect(safe.token).not.toBe(original.token);
    expect(safe.record.entries).toEqual(original.record.entries);
    expect(safe.record.priorPracticeThrough).toBe(1);
    expect(safe.record.draft.member.information).toEqual(original.record.draft.member.information);
    expect(safe.record.draft.actions[0]).toMatchObject({status:'candidate',fieldCheck:''});
    for(const key of ['health','restrictions'] as const){
      const old=original.record.draft.member[key];
      expect(safe.record.draft.member[key]).toMatchObject({status:'unknown',source:old.source,confirmedAt:firstDate});
    }
    if(await button('추가 메모').isVisible())await hit('추가 메모');
    await fill('면담 답변',note);
    await hit('답변 기록');
    const transcript=page.locator('.guided-record');
    await expect(transcript).toContainText(note);
    await fill('면담 답변',pending);
    await hit('저장소 잠그기');
    await hit('입력 유지하고 잠그기');
    await expect(field('면담 답변')).toBeHidden();
    await expect(page.getByText(note,{exact:true})).toBeHidden();
    await submitPassword(page);
    await expect(transcript).toContainText(note);
    await expect(field('면담 답변')).toHaveValue(pending);
    await expect(edition).toBeHidden();
    expect((await stored(page)).token).toBe(safe.token);
    await fits();
    await page.screenshot({path:info.outputPath('unlocked-'+width+'.png'),fullPage:true});

    await reopen(page);
    await expect(edition).toBeDisabled();
    await expect(button('PDF 파일 받기')).toBeHidden();
    await expect(button('실제 전달 확인 기록')).toBeHidden();
    await expect(page.locator('body')).not.toContainText(note);
    const restored=await stored(page);
    expect(restored.token).toBe(safe.token);
    expect(restored.record.entries).toEqual(original.record.entries);
    await fits();
    await page.screenshot({path:info.outputPath('restored-'+width+'.png'),fullPage:true});
    await hit('면담 이어가기');
    await expect(field('면담 답변')).toHaveValue('');
    await expect(transcript).not.toContainText(note);
    await expect(history).toContainText('합성 제한 확인서');
  });
});

test('지금 답한 여유 시간만 바꾸고 건강 확인은 직접 대조한 항목만 유지한다',async({page},info)=>{
  const prior=await savePractice(page);
  const {field,hit}=actions(page);
  await reopen(page);
  await hit('면담 이어가기');
  await hit('가능 시간 다시 묻기');
  await hit('15분');
  await expect(page.locator('.guided-record article')).toHaveCount(1);
  await hit('여기까지 정리');
  await field('반영 · 가능 시간').check();
  await expect(field('반영할 변경')).toContainText('20분 → 15분');
  await expect(field('회원용 질문')).toHaveCount(0);
  await field('불편·건강 상태 기존 확인 유지').check();
  await expect(field('담당자 운동 제한 기존 확인 유지')).not.toBeChecked();
  await page.screenshot({path:info.outputPath('reconfirm.png'),fullPage:true});
  await hit('선택한 내용 반영');
  await storageAction(page,'이 상담 저장');
  await expect(page.getByText(/이 방문자의 상담·확정 이력·전달 기록을/)).toBeVisible();
  const {record}=await stored(page);
  expect(record.draft.member.minutes).toBe(15);
  expect(record.draft.question).toEqual(prior.record.draft.question);
  expect(record.draft.member.health).toEqual(prior.record.draft.member.health);
  expect(record.draft.member.restrictions.status).toBe('unknown');
  expect(record.draft.member.information.status).toBe('unknown');
  expect(record.entries).toEqual(prior.record.entries);
});

test('기존 저장본에 재확인 상태를 쓸 수 없으면 면담을 시작하지 않고 수정값을 보호한다',async({page})=>{
  const prior=await savePractice(page);
  const {field,hit}=actions(page);
  await reopen(page);
  await field('오늘 해결할 질문').fill('저장 전의 수정');
  await page.evaluate(key=>{
    const write=Storage.prototype.setItem;
    Storage.prototype.setItem=function(k,v){
      if(k===key)throw Error('full');
      return write.call(this,k,v);
    };
  },prior.id);
  await hit('면담 이어가기');
  await expect(page.getByRole('alert')).toContainText(/저장|공간/);
  await expect(field('면담 답변')).toBeHidden();
  await expect(field('오늘 해결할 질문')).toHaveValue('저장 전의 수정');
  expect((await stored(page)).token).toBe(prior.token);
});

test('저장본의 확인을 보류하면 다른 탭의 이전 안내문 전달을 멈춘다',async({page,context})=>{
  const prior=await savePractice(page);
  const other=await context.newPage();
  await other.goto('/?view=tools');
  await reopen(other);
  await actions(other).hit('면담 이어가기');
  await expect(other.locator('.guided-interview')).toBeVisible();
  await expect(page.getByRole('alert')).toContainText('다른 화면에서 저장한 상담이 변경');
  await expect(actions(page).field('방문자용 확정 안내문')).toBeHidden();
  await expect(page.locator('.visit-export')).toBeHidden();
  await expect(actions(page).button('실제 전달 확인 기록')).toBeHidden();
  expect((await stored(page)).record.entries).toEqual(prior.record.entries);
});

test('새 제한은 이전 제한 없음으로 처리할 수 없고 대조한 미확인 내용만 저장한다',async({page})=>{
  const prior=await savePractice(page);
  const {field,hit,button}=actions(page);
  await reopen(page);
  await hit('면담 이어가기');
  await field('면담 답변').fill(note);
  await hit('답변 기록');
  await hit('여기까지 정리');
  await expect(field('담당자 운동 제한 기존 확인 유지')).toBeHidden();
  await field('제한 단서 처리').selectOption('recorded');
  await expect(page.getByRole('alert')).toContainText('직접 기록');
  await field('제한 단서 처리').selectOption('pending');
  await field('미확인 제한 메모').fill('점프 허용 범위 확인 필요');
  await hit('선택한 내용 반영');
  await storageAction(page,'이 상담 저장');
  await expect(page.getByText(/이 방문자의 상담·확정 이력·전달 기록을/)).toBeVisible();
  const {record}=await stored(page);
  expect(record.draft.member.restrictions).toEqual({value:'점프 허용 범위 확인 필요',status:'unknown',source:'',confirmedAt:''});
  expect(record.entries).toEqual(prior.record.entries);
  await expect(button('안내문 1판 · 미전달')).toBeDisabled();
});

test('재개 중 직접 바꾼 확인도 새 제한을 대조하지 않고 면담을 버리면 다시 미확인으로 보관한다',async({page})=>{
  await savePractice(page);
  await reopen(page);
  const {field,hit}=actions(page);
  await hit('면담 이어가기');
  await field('면담 답변').fill('무릎이 불편했어요.');
  await hit('답변 기록');
  await hit('여기까지 정리');
  await hit('불편·제한 직접 기록');
  await field('확인 상태 · 불편·건강 상태').selectOption('confirmed');
  page.once('dialog',dialog=>dialog.accept());
  await field('확인 상태 · 담당자 운동 제한').selectOption('not_applicable');
  await field('출처 · 담당자 운동 제한').fill('다시 확인한 출처');
  await field('확인일 · 담당자 운동 제한').fill(firstDate);
  await hit('면담으로 돌아가기');
  await hit('면담으로');
  await field('면담 답변').fill(note);
  await hit('답변 기록');
  page.once('dialog',dialog=>dialog.accept());
  await hit('면담 더보기');
  await hit('면담 버리기');
  await storageAction(page,'이 상담 저장');
  await expect(page.getByText(/이 방문자의 상담·확정 이력·전달 기록을/)).toBeVisible();
  const {record}=await stored(page);
  expect(record.draft.member.health.status).toBe('unknown');
  expect(record.draft.member.restrictions).toMatchObject({status:'unknown',source:'다시 확인한 출처'});
  await reopen(page);
  await expect(actions(page).button('안내문 1판 · 미전달')).toBeDisabled();
});

test('이미 미확인인 상담도 다시 열어 면담하면 다른 탭의 저장 권한을 갱신한다',async({page,context})=>{
  await savePractice(page);
  await reopen(page);
  await actions(page).hit('면담 이어가기');
  await expect(page.locator('.guided-interview')).toBeVisible();
  const safe=await stored(page);
  await reopen(page);
  await actions(page).field('오늘 해결할 질문').fill('이 탭에서만 수정');
  await openStorage(page);
  await actions(page).hit('백업·복원');
  await expect(actions(page).button('암호화 파일 받기')).toBeVisible();
  const other=await context.newPage();
  await other.goto('/?view=tools');
  await reopen(other);
  await actions(other).hit('면담 이어가기');
  await expect(other.locator('.guided-interview')).toBeVisible();
  await expect(page.getByRole('alert')).toContainText('다른 화면에서 저장한 상담이 변경');
  await expect(actions(page).button('암호화 파일 받기')).toBeHidden();
  await expect(actions(page).field('오늘 해결할 질문')).toHaveValue('이 탭에서만 수정');
  const refreshed=await stored(page);
  expect(refreshed.token).not.toEqual(safe.token);
  expect(refreshed.record).toEqual(safe.record);
});

test('비교 화면에서 직접 적은 새 불편도 이전 확인 상태와 함께 옮길 수 없다',async({page})=>{
  await savePractice(page);
  await reopen(page);
  const {hit,field,button}=actions(page);
  await hit('면담 이어가기');
  await hit('여기까지 정리');
  await field('불편·건강 상태 기존 확인 유지').check();
  await field('담당자 운동 제한 기존 확인 유지').check();
  await hit('다른 항목 직접 입력');
  await field('회원용 질문').fill('허리가 아파요.');
  await field('선호·여건').fill('걷기 금지');
  await field('반영 · 회원용 질문').check();
  await expect(field('담당자 운동 제한 기존 확인 유지')).toBeHidden();
  await expect(field('제한 단서 처리')).toBeVisible();
  await expect(button('선택한 내용 반영')).toBeDisabled();
  await field('제한 단서 처리').selectOption('excluded');
  await field('반영 · 선호·여건').check();
  await expect(field('제한 단서 처리')).toHaveValue('');
  await expect(button('선택한 내용 반영')).toBeDisabled();
  await field('반영 · 선호·여건').uncheck();
  await field('반영 · 회원용 질문').uncheck();
  await expect(field('담당자 운동 제한 기존 확인 유지')).not.toBeChecked();
});
