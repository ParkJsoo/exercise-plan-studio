import {expect,test} from '@playwright/test';
import {blankMember,generatePlan,reviewPlan,finalizePlan,type Member} from '../src/studio/model';
import {newVisit,reviewVisit,finalizeVisit,editVisit,suggestVisitActions,proposeVisitAlternatives} from '../src/studio/visitModel';

const date='2026-12-09';
const fact={status:'confirmed' as const,source:'합성 대조',value:'평탄한 실내 통로',confirmedAt:date};
function member():Member {
  return {...blankMember(),age:51,daysPerWeek:2,minutes:23,experience:'실내 보행 시범',activity:'주 2회 보행',equipment:['맨몸'],
    health:{...fact,value:'현재 불편 없음'},information:fact,restrictions:{...fact,status:'not_applicable',value:''}};
}

test('재활 전용 제한란도 지시한 운동·분량과 대조하고 이전판을 보존한다',()=>{
  const m=member();
  m.goal='rehab';
  m.rehab={status:'confirmed',protocol:'합성 R1',version:'2',source:'모의 기록',stage:'실내 보행 검토',functionalStatus:'시범 확인',
    restrictions:'실내로 한정',progression:'다음 방문 시 기능 재확인',confirmedBy:'합성 담당자',confirmedAt:date,maxSessionsPerWeek:2,
    sessionsPerWeek:2,allowed:[{role:'required',restSeconds:0,intensity:'합성 강도 지정',instructions:'평지 보행',load:'별도 중량 없음',
      adjustment:'불편 시 멈춤',exerciseId:'walk',minutes:11,minMinutes:11}]};
  const p=generatePlan(m,'2026-12-14',1);
  const previous=finalizePlan(m,p,reviewPlan(m,p),'합성 관리자');
  for(const note of ['걷기 금지','걷는 시간은 5분 이내','걸을 때는 최대 5분','1회 5분까지만 보행','걷기 최대 5분','유산소 11분 미만','모든 운동 보류']){
    m.rehab.restrictions=note;
    expect(()=>generatePlan(m,p.startDate,1),note).toThrow(/재활 제한/);
    const review=reviewPlan(m,p);
    expect(review.findings.some(f=>f.blocking && f.detail.includes(note))).toBe(true);
    expect(()=>finalizePlan(m,p,review,'합성 관리자')).toThrow();
  }
  for(const note of ['걷기 최대 11분','자전거 금지','통증이 있으면 운동 중단','확인된 목록 밖의 동작 금지','허용된 동작 외 운동 금지']) {
    m.rehab.restrictions=note;
    expect(finalizePlan(m,p,reviewPlan(m,p),'합성 관리자').member.rehab?.restrictions).toBe(note);
  }
  expect(previous.member.rehab?.restrictions).toBe('실내로 한정');
});

function visit(){
  const d=newVisit(date,{member:member()});
  Object.assign(d,{professional:'합성 상담자',reason:'환승 공백 활용',question:'환승 때 어떤 활동이 가능한가요?',summary:'환승 통로를 확인했습니다.',
    nextCheck:'환승 장소와 시간 재확인',place:'환승동',teachBack:'방문자가 시작 지점과 종료 기준을 설명함'});
  const walk=suggestVisitActions(d).find(a=>a.cardId==='walk')!;
  d.actions=[{...walk,status:'selected',minutes:7,when:'수요일 퇴근 후',amount:'휴식 포함 총 7분',fieldCheck:'이동과 방향 전환 확인'}];
  return d;
}
test('상담 요점과 확인 문구에 남은 보류·제외 운동 지시를 정정한 뒤 설명을 확정한다',()=>{
  const d=visit();
  d.summary='수요일 퇴근 후 7분 걸으세요.';
  const prev=finalizeVisit(d,reviewVisit(d));
  const edited=editVisit(d,next=>{next.member.health.value='걷기 금지';});
  expect(edited.actions[0].status).toBe('candidate');
  for (const status of ['held','candidate','declined'] as const) {
    for(const key of ['summary','publicFacts','nextCheck'] as const){
      const changed=editVisit(edited,next=>{
        next.actions[0].status=status; next.actions[0].holdReason='담당자 지시로 걷기 금지';
        next.summary='이동 여건을 설명했습니다.'; next[key]='수요일 퇴근 후 7분 걸으세요.';
      });
      const r=reviewVisit(changed);
      expect(r.findings.some(f=>f.blocking && f.detail.includes('7분 걸으세요'))).toBe(true);
      expect(()=>finalizeVisit(changed,r)).toThrow();
      changed[key]='걷기 7분은 보류하기로 했습니다. 기존 걷기는 담당자에게 확인하세요.';
      expect(finalizeVisit(changed,reviewVisit(changed)).kind).toBe('explanation');
    }
  }
  expect(prev.selected[0].minutes).toBe(7);
});

test('방문 이유와 질문의 걷기 상한은 단일 행동과 같은 시점 합계에 모두 적용한다',()=>{
  const d=visit();
  d.reason='걷기 최대 5분';
  d.question='걷기 8분 이내면 될까요?';
  expect(()=>finalizeVisit(d,reviewVisit(d))).toThrow();
  expect(proposeVisitAlternatives(d,d.actions[0].id,{objective:'time',targetMinutes:6})).toEqual([]);
  Object.assign(d.actions[0],{minutes:3,amount:'휴식 포함 총 3분'});
  d.actions.push({...d.actions[0],id:'two',when:'수요일 퇴근 뒤'});
  const r=reviewVisit(d);
  expect(r.findings.some(f=>f.blocking && f.detail.includes('걷기 합계 6분') && f.detail.includes(d.reason))).toBe(true);
  d.actions[1].when='금요일 퇴근 뒤';
  expect(finalizeVisit(d,reviewVisit(d)).selected.length).toBe(2);
});

test('상담일 뒤의 체성분 선택은 차단하고 제외한 설명과 당일 값은 허용한다',()=>{
  const d=visit();
  d.body={measuredOn:'2026-12-10',device:'가상',source:'manual',conditions:'면담 확인',confirmedBy:'합성 상담자',confirmedAt:'2026-12-11T07:00:00Z',
    values:[{metric:'weight',value:56,unit:'kg',page:null,region:'수기'}]};
  d.selectedMetrics=['weight'];
  expect(()=>finalizeVisit(d,reviewVisit(d))).toThrow();
  d.selectedMetrics=[];
  expect(finalizeVisit(d,reviewVisit(d)).body).toBeNull();
  d.body.measuredOn=date; d.selectedMetrics=['weight'];
  expect(finalizeVisit(d,reviewVisit(d)).body?.measuredOn).toBe(date);
});

test('걷기 상한 표현과 행동 삭제 후 남은 지시를 재확인하고 과거 보류는 구분한다',()=>{
  for(const key of ['reason','question'] as const) for(const text of ['걷기 5분 초과 금지','걷기 5분 이상 금지','걷기 300초 미만','걷기 300초 이하','실내 걷기 5분으로 제한','걷기 5분 제한','걷기는 5분으로 고정']){
    const d=visit(); d[key]=text;
    expect(()=>finalizeVisit(d,reviewVisit(d)),text).toThrow();
    expect(proposeVisitAlternatives(d,d.actions[0].id,{objective:'time',targetMinutes:6})).toEqual([]);
  }
  const d=visit(); d.actions[0].status='held';d.actions[0].holdReason='확인 전 보류';
  d.summary='걷기 7분 하기로 했습니다';
  expect(()=>finalizeVisit(d,reviewVisit(d))).toThrow();
  d.summary='기존에 7분 걷기로 했으나 오늘은 보류합니다';
  expect(finalizeVisit(d,reviewVisit(d)).kind).toBe('explanation');
  d.actions=[];
  for(const text of ['자전거 7분 타세요','스쿼트 8회 반복하세요']){
    d.summary=text;
    expect(()=>finalizeVisit(d,reviewVisit(d))).toThrow();
  }
});

test('선택한 행동의 실천 방법과 대안에도 보류한 동작을 처방할 수 없다',()=>{
  const d=visit();
  d.actions.push({...d.actions[0],id:'ignored',cardId:'squat',title:'맨몸 스쿼트',status:'held',holdReason:'미합의'});
  for(const key of ['method','alternative','adjustment'] as const){
    const edited=editVisit(d,n=>{n.actions[0][key]='맨몸 스쿼트 1세트 5회 반복하세요.';});
    expect(()=>finalizeVisit(edited,reviewVisit(edited))).toThrow();
  }
  expect(finalizeVisit(d,reviewVisit(d)).selected).toHaveLength(1);
});

test('운동을 선택하지 않은 설명 안내에서 향후 실행과 이전 관찰을 구분한다',()=>{
  const d=visit();
  d.actions=[];
  d.member.health.value='오늘부터 걷기 금지';
  for(const text of ['내일부터 점심 후 11분 걷기','매일 복도 걷기 11분 권장','오늘부터 11분 걷도록 합니다.','매일 11분 걷습니다.','오늘부터 매일 11분 걷기, 통증 시 중단']){
    d.summary=text;
    expect(()=>finalizeVisit(d,reviewVisit(d)),text).toThrow();
  }
  for(const text of ['지난주 11분 걸었습니다.','오늘 점심 후 11분 걸었습니다.','내일부터 11분 걷기가 가능한지 확인하세요.']){
    d.summary=text;
    expect(finalizeVisit(d,reviewVisit(d)).kind,text).toBe('explanation');
  }
});

test('요점의 걷기 실행 시간이 선택한 행동과 다르면 재확인을 요청한다',()=>{
  const d=visit();
  d.reason='걷기 최대 6분';
  Object.assign(d.actions[0],{minutes:5,amount:'휴식 포함 총 5분'});
  for (const text of ['수요일 퇴근 후 11분 걸으세요.','매일 11분 걷습니다.','오늘부터 매일 11분 걷기, 통증 시 중단']){
    d.summary=text;
    expect(()=>finalizeVisit(d,reviewVisit(d)),text).toThrow();
  }
  for(const text of ['수요일 퇴근 후 5분 걸으세요.','지난주 11분 걸었습니다.']){
    d.summary=text;
    expect(finalizeVisit(d,reviewVisit(d)).kind).toBe('practice');
  }
});
