import { expect, test } from '@playwright/test';
import { finalizeVisit, newVisit, proposeVisitAlternatives, reviewVisit, suggestVisitActions } from '../src/studio/visitModel';

function walking(...times:string[]) {
  const d = newVisit('2026-06-01');
  const fact = {status:'confirmed' as const, value:'실내 활동 확인', source:'합성 상담', confirmedAt:d.date};
  Object.assign(d, {reason:'교대 중 짧은 활동', question:'어떻게 시작할까요?', place:'실내 복도',
    summary:'복도에서 짧게 걷기', professional:'합성 상담자', teachBack:'시작 시점 설명'});
  Object.assign(d.member, {age:39, activity:'실내 이동', experience:'평지 보행', equipment:['맨몸','자전거'],
    information:fact, health:{...fact}, restrictions:{...fact, status:'not_applicable', value:''}, minutes:12,
    trainingProfile:{aerobicCardId:'walk', familiarResistanceIds:[], maxAerobicMinutes:6, maxResistanceSets:null}});
  const walk = suggestVisitActions(d).find(a => a.cardId === 'walk')!;
  d.actions = times.map((when,i) => ({...walk, id:'walk-'+i, status:'selected', when, minutes:4,
    amount:'총 4분', where:i ? '실내복도에서.' : '실내 복도', rest:'없음', fieldCheck:'시범 확인'}));
  return d;
}
const blocks = (d:ReturnType<typeof walking>) => reviewVisit(d).findings.filter(f=>f.blocking);

test('비대여 단발은 상담일 대신 실천일을 제외·수행 불가 기간의 양 끝 날짜와 대조한다',()=>{
  const d=walking('2026-06-02 화요일 점심 뒤');
  const action=d.actions[0];
  action.recurrence='once';
  for(const kind of ['exclude','unable'] as const) {
    d.member.exerciseChoices=[{cardId:'walk',kind,from:'2026-06-02',to:'2026-06-03'}];
    for(const when of ['2026-06-02 화요일 점심 뒤','2026-06-03 09:00']) {
      action.when=when;
      expect(blocks(d)[0]).toMatchObject({status:'conflict',actionId:action.id});
      expect(()=>finalizeVisit(d,reviewVisit(d))).toThrow();
      expect(proposeVisitAlternatives(d,action.id,{objective:'time',targetMinutes:2})).toEqual([]);
    }
    for(const when of ['2026-06-01 월요일 점심 뒤','2026-06-04 (목) 09:00']) {
      action.when=when;
      expect(finalizeVisit(d,reviewVisit(d)).selected[0].when).toBe(when);
      expect(proposeVisitAlternatives(d,action.id,{objective:'time',targetMinutes:2})).toHaveLength(1);
    }
  }
});

test('단발 실천일이 모호하면 관련 운동의 향후 제외를 해제하지 않는다',()=>{
  const d=walking('점심 뒤');
  const action=d.actions[0];
  action.recurrence='once';
  d.member.exerciseChoices=[{cardId:'walk',kind:'exclude',from:'2026-06-02',to:'2026-06-02'}];
  for(const when of ['점심 뒤','2026-06-31','2026-05-31','2026-06-01 또는 2026-06-02','2026-06-01 화요일 점심 뒤']) {
    action.when=when;
    expect(blocks(d)[0]).toMatchObject({status:'unknown',actionId:action.id});
    expect(()=>finalizeVisit(d,reviewVisit(d))).toThrow();
  }
  action.when='점심 뒤';
  d.member.exerciseChoices[0].cardId='cycle';
  expect(blocks(d)).toEqual([]);
  action.alternative='고정식 자전거를 타세요.';
  expect(blocks(d).some(f=>f.actionId===action.id && f.detail.includes('실천일'))).toBe(true);
});

test('선택한 행동 지시는 실천일에 대조하고 상담 요점과 확인 문구는 상담일에 대조한다',()=>{
  const d=walking('2026-06-04 목요일 점심 뒤');
  d.summary='실천 시점 확인';
  d.member.exerciseChoices=[{cardId:'walk',kind:'exclude',from:'2026-06-01',to:'2026-06-02'}];
  Object.assign(d.actions[0],{recurrence:'once',method:'평지에서 걷기를 하세요'});
  expect(finalizeVisit(d,reviewVisit(d)).selected).toHaveLength(1);
  for (const field of ['summary','publicFacts','nextCheck'] as const) {
    const next={...d,[field]:'평지에서 걷기를 하세요'};
    expect(blocks(next).some(f=>f.detail.includes('제외 기간'))).toBe(true);
  }
  d.actions[0].when='2026-06-02 화요일 점심 뒤';
  expect(()=>finalizeVisit(d,reviewVisit(d))).toThrow();
});

test('상담 시간 합산 · 일정이 겹치는 요일에만 걷기와 총시간을 합해 한 번 알린다', () => {
  for (const times of [['월·목 점심 식사 후','목요일 점심 뒤'], ['매주 월요일과 목요일 점심 뒤에','목, 월 점심 후'],
    ['목요일 오전 9시','목 09:00.'], ['월ㆍ목 점심 후','목요일 점심 뒤.'], ['오후 1시 반','13:30'], ['매일 오전 12시','수요일 00:00'], ['오후 12시 5분','１２：０５']]) {
    const d = walking(...times);
    d.preference = '걷기 최대 7분';
    d.member.minutes = 7;
    expect(blocks(d), times.join(' / ')).toHaveLength(1);
    const [finding] = blocks(d);
    expect(finding.actionId).toBe('walk-1');
    for (const part of ['선택 운동 합계 8분','걷기 합계 8분','회당 유산소 상한 6분']) expect(finding.detail).toContain(part);
    expect(()=>finalizeVisit(d,reviewVisit(d))).toThrow();
  }
  const d = walking('월·목 점심 뒤','월요일 점심 후','목요일 점심 후');
  d.member.trainingProfile!.maxAerobicMinutes = 8;
  expect(blocks(d)).toEqual([]);
  d.actions[1].when = '목요일 점심 뒤';
  expect(blocks(d)).toHaveLength(1);
  expect(blocks(d)[0].detail).toContain('합계 12분');
});

test('상담 시간 합산 · 서로 다른 시간과 장소 및 보류는 제외한다', () => {
  for (const times of [['월·목 점심 뒤','금요일 점심 뒤'], ['목요일 점심 전','목 점심 후'],
    ['오후 1시','오전 1시'], ['오후 1시 5분','13:15'], ['월요일 13:00','화요일 13:00']]) {
    const d = walking(...times);
    expect(blocks(d), times.join(' / ')).toEqual([]);
  }
  const d = walking('월요일 오후 1시','월 13시');
  d.actions[1].where = '별관 실내 복도';
  expect(blocks(d)).toEqual([]);
  d.actions[1].where = '실내 복도';
  d.actions[1].rest = '필요하면 휴식';
  expect(blocks(d)[0].status).toBe('unknown');
  d.actions[1].status = 'held';
  d.actions[1].holdReason = '시간 확인 예정';
  expect(finalizeVisit(d,reviewVisit(d)).selected).toHaveLength(1);
});

test('상담 시간 합산 · 회원 정보의 걷기와 유산소 상한, 엄격한 미만과 혼합 활동을 구분한다', () => {
  const d = walking('화·목 오후 2시','목요일 14:00');
  expect(blocks(d)[0].status).toBe('conflict');
  d.member.trainingProfile!.maxAerobicMinutes = null;
  for (const text of ['걷기 최대 6분', '유산소 6분 이내', '걷기 8분 미만']) {
    d.member.information.value = text;
    expect(blocks(d)).toHaveLength(1);
    expect(blocks(d)[0].detail).toContain(text);
    expect(blocks(d)[0].detail).toContain('합계 8분');
  }
  d.member.information.value = '걷기 최대 8분';
  expect(blocks(d)).toEqual([]);
  const bike = suggestVisitActions(d).find(a=>a.cardId==='cycle')!;
  Object.assign(d.actions[1], {cardId:bike.cardId, title:bike.title, equipment:bike.equipment,
    method:bike.method, alternative:bike.alternative});
  d.member.information.value = '걷기 최대 6분';
  expect(blocks(d)).toEqual([]);
  d.member.information.value = '유산소 최대 6분';
  expect(blocks(d)[0].detail).toContain('유산소 회차 합계 8분');
});

test('상담 시간 합산 · 수기 자전거와 생략된 공백도 같은 상한으로 검토한다',()=>{
  for(const times of [['월요일 기상 직후','월요일기상직후'],['월 목 점심 후','월목 점심 후']]) {
    const d=walking(...times);
    d.member.trainingProfile!.maxAerobicMinutes=null;
    d.member.health.value='자전거 최대 6분';
    for (const a of d.actions) Object.assign(a,{cardId:'',title:'페달 돌리기',purpose:'유산소 운동',equipment:'자전거',
      method:'안장을 맞춘 뒤 페달을 천천히 돌리세요.',alternative:'여건이 어려우면 보류합니다.'});
    expect(blocks(d)).toHaveLength(1);
    expect(blocks(d)[0].detail).toContain('자전거 회차 합계 8분');
    d.actions[0].method='걷기 대신 안장을 맞춘 뒤 페달을 천천히 돌리세요.';
    expect(blocks(d).some(f=>f.detail.includes('자전거 회차 합계 8분'))).toBe(true);
    d.actions.shift();
    d.actions[0].purpose='페달 동작 익히기';
    d.member.health.value='자전거 최대 3분';
    expect(blocks(d).some(f=>f.detail.includes('자전거 회차 합계 4분'))).toBe(true);
  }
});

test('상담 시간 합산 · 대여 기간 안에서 같은 요일에 실제로 겹치는 행동만 합한다', async()=>{
  const {stock,requirement}=await import('../src/studio/inventory');
  const d=walking('매주 월요일 점심 뒤','월요일 점심 식사 후');
  const today=new Date('2026-06-01T04:00:00Z');
  const item={...stock('자전거'),access:'received' as const,start:d.date,end:'2026-07-01'};
  d.member.inventory={weekly:[],places:[{id:'home',name:'실내 복도',items:[item],complete:true}]};
  for(const a of d.actions) Object.assign(a,{cardId:'cycle',title:'고정식 자전거',equipment:'자전거',placeId:'home',backup:null,
    method:'안장을 맞춘 뒤 페달을 천천히 돌리세요.',alternative:'여건이 어려우면 보류합니다.',
    useFrom:d.date,useUntil:'2026-06-10',allocation:{primary:requirement(item)},recurrence:'repeat'});
  const second=d.actions[1];
  second.useUntil='2026-06-23';
  for(const from of ['2026-06-15','2026-06-09']){
    second.useFrom=from;
    expect(finalizeVisit(d,reviewVisit(d,today),today).selected).toHaveLength(2);
  }
  second.useFrom='2026-06-08';
  expect(reviewVisit(d,today).findings.some(f=>f.detail.includes('유산소 합계 8분'))).toBe(true);
  d.actions[0].recurrence='once';
  expect(finalizeVisit(d,reviewVisit(d,today),today).selected).toHaveLength(2);
  // Switching from repeat to once hides the previous end date.
  d.member.exerciseChoices=[{cardId:'cycle',kind:'exclude',from:'2026-06-02',to:'2026-06-02'}];
  expect(finalizeVisit(d,reviewVisit(d,today),today).selected).toHaveLength(2);
  for(const when of ['2026-06-02 화요일 점심 뒤','2026년 6월 2일 점심 뒤','2026-6-2 화요일 점심 뒤','6/2 점심 뒤','내일 점심 뒤']) {
    d.actions[0].when=when;
    const review=reviewVisit(d,today);
    expect(review.findings.some(f=>f.blocking && f.detail.includes('실천 시작일')),when).toBe(true);
    expect(()=>finalizeVisit(d,review,today)).toThrow();
  }
  d.actions[0].when='2026-06-01 월요일 점심 뒤';
  expect(finalizeVisit(d,reviewVisit(d,today),today).selected).toHaveLength(2);
  d.actions[0].when='매주 월요일 점심 뒤';
  d.member.exerciseChoices=[];
  d.actions[0].useFrom='2026-06-02';
  expect(reviewVisit(d,today).findings.filter(f=>f.blocking)).toMatchObject([{title:'실천일과 요일 불일치'}]);
  expect(()=>finalizeVisit(d,reviewVisit(d,today),today)).toThrow();
  d.actions[0].when='월·화 점심 뒤';
  expect(finalizeVisit(d,reviewVisit(d,today),today).selected).toHaveLength(2);
});
