import {expect,test} from '@playwright/test';
import {newVisit,suggestVisitActions,reviewVisit,finalizeVisit} from '../src/studio/visitModel';
import {stock,requirement} from '../src/studio/inventory';

function schedule(first:string,second:string) {
  const d=newVisit('2026-12-14');
  const fact={status:'confirmed' as const,value:'실내 이동',source:'합성 면담',confirmedAt:d.date};
  Object.assign(d,{reason:'실내 활동',question:'언제 시작하나요?',place:'실내 복도',summary:'시점과 장소 확인',
    nextCheck:'여건 재확인',professional:'합성 확인자',teachBack:'질문 기회 제공'});
  Object.assign(d.member,{age:39,experience:'보행 경험',activity:'평지 이동',minutes:6,equipment:['맨몸'],
    information:fact,health:{...fact},restrictions:{...fact,status:'not_applicable',value:''}});
  const walk=suggestVisitActions(d).find(a=>a.cardId==='walk')!;
  d.actions=[first,second].map((when,i)=>({...walk,id:'walk-'+i,status:'selected',when,
    recurrence:when.startsWith('2026')?'once':'repeat',amount:'총 4분',minutes:4,rest:'없음',fieldCheck:'현장 확인'}));
  return d;
}

test('날짜가 특정된 단발을 같은 요일의 반복 및 같은 날짜의 시각과 합산한다',()=>{
  for(const [first,second] of [
    ['월요일 점심 뒤','2026-12-14 월요일 점심 뒤'],
    ['매일 점심 뒤','2026-12-14 점심 뒤'],
    ['월·목 점심 뒤','2026-12-17 (목) 점심 식사 후'],
    ['2026-12-14 13:00','2026-12-14 오후 1시'],
    ['매주 목요일 오전 9시','2026-12-17 09:00'],
  ]) {
    const d=schedule(first,second);
    const review=reviewVisit(d);
    const blocked=review.findings.filter(f=>f.blocking);
    expect(blocked,first+' / '+second).toHaveLength(1);
    expect(blocked[0].detail).toContain('선택 운동 합계 8분');
    expect(()=>finalizeVisit(d,review)).toThrow();
    d.member.minutes=8;
    expect(finalizeVisit(d,reviewVisit(d)).selected).toHaveLength(2);
  }
});

test('서로 다른 날·시각·장소와 요일이 불명확한 표기를 같은 시점으로 추정하지 않는다',()=>{
  for(const [first,second] of [
    ['월요일 점심 뒤','2026-12-15 화요일 점심 뒤'],
    ['월요일 13:00','2026-12-14 오후 1시 5분'],
    ['2026-12-14 13:00','2026-12-21 13:00'],
    ['2026-12-14 13:00','2026-12-15 오후 1시'],
    ['월요일 점심 뒤','2026-12-14 화요일 점심 뒤'],
    ['매일 점심 뒤','2026-12-14 또는 2026-12-15 점심 뒤'],
  ]) {
    const d=schedule(first,second);
    expect(reviewVisit(d).findings.filter(f=>f.blocking),first+' / '+second).toEqual([]);
  }
  const d=schedule('매일 점심 뒤','2026-12-14 점심 뒤');
  d.actions[1].where='별관 복도';
  expect(finalizeVisit(d,reviewVisit(d)).selected).toHaveLength(2);
});

test('서로 다른 단발 날짜를 반복 행동 하나가 연결해도 세 행동을 중복 합산하지 않는다',()=>{
  const d=schedule('월요일 점심 뒤','2026-12-14 점심 뒤');
  d.actions.push({...d.actions[1],id:'other-day',when:'2026-12-21 점심 뒤'});
  const blocked=reviewVisit(d).findings.filter(f=>f.blocking);
  expect(blocked).toHaveLength(2);
  for(const finding of blocked) expect(finding.detail).toContain('선택 운동 합계 8분');
  d.member.minutes=8;
  expect(finalizeVisit(d,reviewVisit(d)).selected).toHaveLength(3);
});

test('반복 행동도 명시된 첫 실천일에는 같은 시점의 단발과 합산한다',()=>{
  for(const when of ['2026-12-14 13:00','2026-12-14 점심 뒤']) {
    const d=schedule(when,when);
    d.actions[0].recurrence='repeat';
    const review=reviewVisit(d);
    expect(review.findings.some(f=>f.blocking && f.detail.includes('선택 운동 합계 8분'))).toBe(true);
    expect(()=>finalizeVisit(d,review)).toThrow();
    d.actions[1].when=when.replace('12-14','12-21');
    expect(finalizeVisit(d,reviewVisit(d)).selected).toHaveLength(2);
  }
});

test('대여 단발은 별도 실천 시작일과 시점만 있어도 같은 요일의 대여 반복과 합산한다',()=>{
  const d=schedule('점심 뒤','월요일 점심 뒤');
  const today=new Date('2026-12-14T03:00:00Z');
  const item={...stock('자전거'),access:'received' as const,start:d.date,end:'2026-12-31'};
  d.member.inventory={weekly:[],places:[{id:'a',name:d.place,items:[item],complete:true}]};
  for(const a of d.actions) Object.assign(a,{cardId:'cycle',title:'고정식 자전거',equipment:'자전거',placeId:'a',backup:null,
    method:'안장을 맞추고 페달을 돌리세요.',alternative:'여건이 어려우면 보류합니다.',
    useFrom:d.date,allocation:{primary:requirement(item)}});
  d.actions[0].recurrence='once';
  d.actions[1].useUntil='2026-12-21';
  for(const pair of [['2026-12-14 점심 뒤','점심 뒤'],['월요일 점심 뒤','점심 뒤'],['점심 뒤','점심 뒤'],['점심 뒤','월요일 점심 뒤'],['오후 1시','월요일 13:00']]) {
    [d.actions[0].when,d.actions[1].when]=pair;
    const review=reviewVisit(d,today);
    const blocks=review.findings.filter(f=>f.blocking);
    expect(blocks,pair.join(' / ')).toHaveLength(1);
    expect(blocks[0].detail).toContain('선택 운동 합계 8분');
    expect(()=>finalizeVisit(d,review,today)).toThrow();
  }
  d.actions[1].when='점심 뒤';
  for (const day of ['2026-12-15','2026-12-21']) {
    d.actions[0].useFrom=day;
    for (const when of ['점심 뒤',day+' 점심 뒤']) {
      d.actions[0].when=when;
      expect(finalizeVisit(d,reviewVisit(d,today),today).selected).toHaveLength(2);
    }
  }
  d.actions[0].when='오후 1시';
  d.actions[1].when='월요일 13:00';
  for (const from of ['2026-12-15','2026-12-28']) {
    d.actions[0].useFrom=from;
    expect(finalizeVisit(d,reviewVisit(d,today),today).selected).toHaveLength(2);
  }
});
