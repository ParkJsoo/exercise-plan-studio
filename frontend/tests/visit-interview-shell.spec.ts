import { expect, test, type Page } from '@playwright/test';
import { storageAction, submitPassword } from './vaultTask';

const button=(page:Page,name:string)=>page.getByRole('button',{name,exact:true});
const field=(page:Page,name:string)=>page.getByLabel(name,{exact:true});
const open=async(page:Page)=>{
  await button(page,'상담 시작').click();
  await button(page,'면담 시작').click();
};
const buffer=(page:Page)=>field(page,'면담 답변');
const writes=(page:Page)=>page.evaluate(()=>Object.entries(localStorage).filter(([k])=>k.startsWith('exercise-plan-studio.visit.v1.')));

test('새 상담의 기본 진입과 기존 메모·항목별 진입',async({page})=>{
  await page.goto('/?view=tools');
  await expect(button(page,'메모로 상담 시작')).toBeVisible();
  await expect(button(page,'상담 시작')).toHaveClass(/primary/);
  await expect(button(page,'면담 도우미')).toHaveCount(0);
  await button(page,'항목별로 입력').click();
  await expect(field(page,'오늘 해결할 질문')).toBeVisible();
  await expect(button(page,'면담으로 이어가기')).toHaveCount(1);
});

test.describe('면담 세션',()=>{

  test('기본 정보는 선택이고 다음 방문자에게 넘어가지 않는다',async({page})=>{
    await page.goto('/?view=tools');
    await button(page,'상담 시작').click();
    await expect(page.getByRole('heading',{name:'기본 정보'})).toBeVisible();
    await expect(buffer(page)).toBeHidden();
    await field(page,'호칭 (저장 안 함)').fill('여울');
    await field(page,'나이 (선택)').fill('123');
    await button(page,'면담 시작').click();
    await expect(page.getByRole('alert')).toContainText('0~120');
    await field(page,'나이 (선택)').fill('');
    await field(page,'연령대 (참고용)').selectOption('30대');
    await button(page,'중단·인계').click();
    await button(page,'인계 취소').click();
    await expect(field(page,'호칭 (저장 안 함)')).toHaveValue('여울');
    await button(page,'면담 시작').click();
    await expect(page.getByText('연령대 · 30대')).toBeVisible();
    await expect(page.getByRole('heading',{name:'여울 · 면담'})).toBeVisible();
    await button(page,'다음 방문자 시작').click();
    await button(page,'면담과 미저장 변경 버리기').click();
    await expect(field(page,'호칭 (저장 안 함)')).toHaveValue('');
    await expect(field(page,'연령대 (참고용)')).toHaveValue('');
    await expect(field(page,'나이 (선택)')).toHaveValue('');
    await button(page,'면담 시작').click();
    await expect(buffer(page)).toBeVisible();
    expect(await writes(page)).toEqual([]);
  });

  test('기본 정보에서 새 면담을 시작하고 기존 회원과 저장본에는 이어가기를 제공한다',async({page})=>{
    await page.goto('/?view=tools');
    await button(page,'새 운동계획 만들기').click();
    await field(page,'실제 나이').fill('42');
    await button(page,'시작으로').click();
    await expect(button(page,'상담 시작')).toHaveCount(0);
    await button(page,'항목별로 입력').click();
    await button(page,'저장하지 않고 상담 시작').click();
    await expect(field(page,'오늘 해결할 질문')).toBeVisible();
    await expect(button(page,'면담으로 이어가기')).toHaveCount(0);
    await expect(button(page,'면담 이어가기')).toBeVisible();
    await button(page,'다음 방문자 시작').click();
    await button(page,'저장하지 않고 닫기').click();
    await button(page,'정보·측정').click();
    await page.getByText('활동·경험·실천 여건',{exact:true}).click();
    await field(page,'나이 (선택)').fill('35');
    await storageAction(page,'이 상담 저장');
    await button(page,'면담으로 이어가기').click();
    await expect(buffer(page)).toBeVisible();
    await button(page,'기본 정보 수정').click();
    await expect(field(page,'나이 (선택)')).toHaveValue('35');
    await button(page,'면담으로 돌아가기').click();
    await button(page,'시작 화면으로').click();
    await button(page,'면담과 미저장 변경 버리기').click();
    await page.reload();
    await button(page,'저장한 상담').click();
    await submitPassword(page);
    await page.getByRole('button',{name:/보관 번호 .* 열기/}).click();
    await button(page,'선택한 상담 열기').click();
    await expect(field(page,'오늘 해결할 질문')).toBeVisible();
    await expect(button(page,'면담으로 이어가기')).toHaveCount(0);
    await expect(button(page,'면담 이어가기')).toBeVisible();
  });

  test('확인 전 측정값을 보호하고 인계를 취소하면 대조와 미제출 메모로 돌아간다',async({page})=>{
    await page.setViewportSize({width:390,height:844});
    await page.goto('/?view=tools');
    await open(page);
    await buffer(page).fill('합성 메모 보존');
    await button(page,'기본 정보 수정').click();
    await field(page,'나이 (선택)').fill('39');
    await page.getByText('키·몸무게 및 인바디 입력',{exact:true}).click();
    await field(page,'기기 표기 (선택)').fill('합성 기기');
    await button(page,'면담으로 돌아가기').click();
    await expect(page.getByRole('alert')).toContainText('측정 자료를 확인');
    await button(page,'중단·인계').click();
    await expect(field(page,'기기 표기 (선택)')).toBeHidden();
    await button(page,'인계 취소').click();
    await expect(field(page,'기기 표기 (선택)')).toHaveValue('합성 기기');
    await button(page,'체성분 없이 계속').click();
    await button(page,'면담으로 돌아가기').click();
    await expect(buffer(page)).toHaveValue('합성 메모 보존');
  });

  test('입력 중 검토·저장을 막고 이탈 취소와 다음 방문자를 구분한다',async({page})=>{
    await page.goto('/?view=tools');
    await open(page);
    await buffer(page).fill('합성 원문 A');
    await expect(button(page,'이 기기에 저장')).toHaveCount(0);
    await expect(button(page,'이 상담 저장')).toHaveCount(0);
    await expect(page.getByText('면담을 정리한 뒤 선택한 내용을 저장할 수 있습니다.')).toBeVisible();
    await button(page,'저장본·백업').click();
    await expect(button(page,'백업·복원')).toHaveCount(0);
    await expect(page.getByText(/후 백업·복원을 이용하세요/)).toBeVisible();
    for(const label of ['행동 선택','검토 준비','현재 상담 내용 검토','방문자 안내문 확정'])
      await expect(button(page,label)).toHaveCount(0);
    await button(page,'다음 방문자 시작').click();
    await expect(buffer(page)).toBeHidden();
    await page.keyboard.press('Escape');
    await expect(buffer(page)).toHaveValue('합성 원문 A');
    await button(page,'다음 방문자 시작').click();
    await button(page,'면담과 미저장 변경 버리기').click();
    await button(page,'면담 시작').click();
    await expect(buffer(page)).toHaveValue('');
    expect(await writes(page)).toEqual([]);
  });

  test('목록에서 선택한 저장본이 사라져도 기존 면담을 버리지 않는다',async({page})=>{
    await page.goto('/?view=tools');
    await button(page,'항목별로 입력').click();
    await field(page,'오늘 해결할 질문').fill('첫 방문자');
    await storageAction(page,'이 상담 저장');
    await button(page,'다음 방문자 시작').click();
    await button(page,'빈 상담 시작').click();
    await button(page,'면담으로 이어가기').click();
    await buffer(page).fill('두 번째 방문자 임시 기록');
    await storageAction(page,'보관한 상담 열기');
    await page.getByRole('button',{name:/보관 번호 .* 열기/}).click();
    const [[id]]=await writes(page);
    await page.evaluate(key=>localStorage.removeItem(key),id);
    await button(page,'면담과 미저장 변경 버리기').click();
    await expect(page.getByRole('alert')).toBeVisible();
    await button(page,'현재 상담 유지').click();
    await expect(buffer(page)).toHaveValue('두 번째 방문자 임시 기록');
  });

  test('인계 취소 시 진행 중인 답을 복구하고 확정 후 일반 화면은 닫는다',async({page})=>{
    await page.goto('/?view=tools');
    await open(page);
    await buffer(page).fill('미제출 답변');
    await button(page,'중단·인계').click();
    await expect(buffer(page)).toBeHidden();
    await button(page,'실제 인계 기록 확정').click();
    await expect(page.getByRole('alert')).toContainText('실제 인계');
    await button(page,'인계 취소').click();
    await expect(buffer(page)).toHaveValue('미제출 답변');
    await button(page,'중단·인계').click();
    await field(page,'확인 상담자').fill('합성 상담자');
    await field(page,'기관 절차·출처').fill('합성 절차');
    await field(page,'중단·인계 기록').fill('인계 완료');
    await button(page,'실제 인계 기록 확정').click();
    await expect(page.getByRole('heading',{name:'중단·인계 기록'})).toBeVisible();
    await expect(buffer(page)).toHaveCount(0);
    await expect(button(page,'면담으로 이어가기')).toHaveCount(0);
    await expect(button(page,'면담 이어가기')).toHaveCount(0);
    await storageAction(page,'이 상담 저장');
    expect(await writes(page)).toHaveLength(1);
  });

  test('자동 저장과 잠금 직전 쓰기를 멈추고 유지 잠금·닫기 잠금을 분리한다',async({page})=>{
    await page.goto('/?view=tools');
    await button(page,'항목별로 입력').click();
    await storageAction(page,'이 작업 자동 저장 켜기');
    const before=await writes(page);
    expect(before).toHaveLength(1);
    await button(page,'면담으로 이어가기').click();
    await expect(buffer(page)).toBeVisible();
    const initial=await writes(page);
    expect(initial).toHaveLength(1);
    expect(initial).not.toEqual(before);
    await buffer(page).fill('잠금 후 이어갈 메모');
    await button(page,'중단·인계').click();
    await field(page,'기관 절차·출처').fill('임시 기록');
    await button(page,'저장소 잠그기').click();
    await button(page,'입력 유지하고 잠그기').click();
    await expect(field(page,'기관 절차·출처')).toBeHidden();
    await submitPassword(page);
    await expect(field(page,'기관 절차·출처')).toHaveValue('임시 기록');
    expect(await writes(page)).toEqual(initial);
    page.once('dialog',d=>d.accept());
    await button(page,'인계 취소').click();
    await button(page,'저장소 잠그기').click();
    page.once('dialog',d=>d.dismiss());
    await button(page,'화면 닫고 잠그기').click();
    await expect(buffer(page)).toHaveValue('잠금 후 이어갈 메모');
    await button(page,'저장소 잠그기').click();
    page.once('dialog',d=>d.accept());
    await button(page,'화면 닫고 잠그기').click();
    await expect(button(page,'메모로 상담 시작')).toBeVisible();
    await expect(buffer(page)).toHaveCount(0);
    expect(await writes(page)).toEqual(initial);
  });

  test('다른 탭의 잠금은 미제출 답변을 가리고 다시 열면 같은 면담을 유지한다',async({page,context})=>{
    await page.goto('/?view=tools');
    await button(page,'항목별로 입력').click();
    await storageAction(page,'이 상담 저장');
    await button(page,'면담으로 이어가기').click();
    await buffer(page).fill('다른 탭에서 가릴 합성 답변');
    const other=await context.newPage();
    await other.goto('/?view=tools');
    await button(other,'항목별로 입력').click();
    await storageAction(other,'이 상담 저장');
    await button(other,'저장소 잠그기').click();
    await button(other,'입력 유지하고 잠그기').click();
    await expect(page.getByRole('dialog')).toContainText('작업 화면이 잠겼습니다');
    await expect(buffer(page)).toBeHidden();
    await page.bringToFront();
    await submitPassword(page);
    await expect(buffer(page)).toHaveValue('다른 탭에서 가릴 합성 답변');
  });
});
