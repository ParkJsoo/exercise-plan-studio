import {test,expect} from '@playwright/test';
import {blankMember,editPlan,generatePlan,reviewPlan,finalizePlan,proposeAlternatives,alternativeObstacle,makeExercise,type Member} from '../src/studio/model';

const start='2027-04-05';
function member(minutes=4):Member {
  const fact={status:'confirmed' as const,source:'합성 확인서',confirmedAt:'2025-07-01',value:'문진 완료'};
  return {...blankMember(),age:41,daysPerWeek:2,minutes:37,activity:'고정식 자전거 이용 경험',experience:'지지 높이를 정하고 푸시업 연습',
    equipment:['맨몸','자전거'],health:fact,information:{...fact,value:'목표 및 환경 확인. 고정식 자전거는 회차당 최대 4분까지.'},
    restrictions:{...fact,value:'',status:'not_applicable'},trainingProfile:{familiarOnly:true,
      familiarResistanceIds:['push-up'],aerobicCardId:'cycle',startAerobicMinutes:minutes,maxResistanceSets:null,maxAerobicMinutes:null}};
}

test('유산소 메모 · 명시 상한에 맞는 네 회차는 보존하고 상한을 넘는 시작량은 자동 축소하지 않는다',()=>{
  const m=member(),p=generatePlan(m,start,2);
  const snapshot=finalizePlan(m,p,reviewPlan(m,p),'합성');
  expect(p.sessions.map(s=>s.exercises.find(e=>e.cardId==='cycle')?.minutes)).toEqual([4,4,4,4]);
  m.trainingProfile!.startAerobicMinutes=9;
  expect(()=>generatePlan(m,start,2)).toThrow(/최대 4분까지.*9분/);
  expect(m.trainingProfile!.startAerobicMinutes).toBe(9);
  expect(snapshot.member.trainingProfile?.startAerobicMinutes).toBe(4);
});

test('유산소 메모 · 다른 운동과 과거 수행 시간은 구분하고 금지·허용 경계·불명확한 단위는 보류한다',()=>{
  const m=member();
  m.information.value='걷기 최대 3분. 고정식 자전거 4분 초과 금지.';
  m.activity='지난주 고정식 자전거 3분 수행. 자전거 연장 금지';
  expect(generatePlan(m,start,1).sessions).toHaveLength(2);
  m.restrictions={...m.health,value:'고정식 자전거 금지.'};
  expect(()=>generatePlan(m,start,1)).toThrow(/자전거 금지/);
  m.restrictions={...m.health,status:'not_applicable',value:''};
  for(const text of ['최대 3분 고정식 자전거','자전거 4분 이상 불가','금지: 사이클','자전거 4분 이상 금지','고정식 자전거 최대 ３분 ３０초','유산소 3분 이내','자전거 최대 삼 분','자전거 사용 금지']){
    m.information.value=text;
    expect(()=>generatePlan(m,start,1),text).toThrow(/메모|제한|금지/);
  }
});

test('유산소 메모 · 수기로 나눈 동작과 직접 바꾼 시간도 회차 합계로 대조하고 대안과 확정을 막는다',()=>{
  const m=member(),p=generatePlan(m,start,1);
  const next=editPlan(p,d=>d.sessions[0].exercises.push({...makeExercise('cycle'),cardId:'custom',name:'실내 자전거',minutes:1}));
  const request={scope:'week' as const,week:0,goal:'분량 유지',reason:'일정 변경'};
  const review=reviewPlan(m,next);
  expect(review.findings.some(f=>f.blocking && f.status==='conflict' && f.detail.includes('합계 5분'))).toBe(true);
  expect(()=>finalizePlan(m,next,review,'합성')).toThrow();
  expect(proposeAlternatives(m,next,request)).toEqual([]);
  expect(alternativeObstacle(m,next,request)).toContain('합계 5분');
  m.information.value='유산소 운동 최대 4분';
  const mixed=editPlan(p,d=>d.sessions[0].exercises.push({...makeExercise('walk'),minutes:1}));
  expect(()=>finalizePlan(m,mixed,reviewPlan(m,mixed),'합성')).toThrow();
});

test('합산 대상이나 금지 범위가 불분명한 원문은 앞 동작도 보류한다',()=>{
  const m=member(9);
  for(const text of ['자전거 4분 이상 타기 금지','자전거 4분 초과 운동 금지','자전거 4분 이상 사용 불가','자전거 4분 이상은 금지','자전거 4분 초과는 불가','자전거 4분 넘기지 않기','자전거를 타지 말 것','자전거 하지 마세요','자전거 최대 1 2분']){
    m.information.value=text;
    expect(()=>generatePlan(m,start,1),text).toThrow(/메모|제한|금지/);
  }
  m.trainingProfile!.aerobicCardId='walk';
  for(const text of ['걷기 및 자전거 금지','걷기·자전거 최대 4분','유산소 운동은 걷기와 자전거를 합해 최대 4분']){
    m.information.value=text;
    expect(()=>generatePlan(m,start,1),text).toThrow(/걷기|유산소/);
  }
});

test('유산소 메모 · 준비운동 뒤의 시간 상한과 문장 종결형도 종목 금지와 구분한다',()=>{
  for(const text of ['고정식 자전거 4분 초과 금지입니다.', '준비운동 후 자전거 4분 초과 금지','자전거 4분 초과 금지합니다.']){
    const m=member(4);
    m.information.value=text;
    expect(generatePlan(m,start,1).sessions).toHaveLength(2);
    m.trainingProfile!.startAerobicMinutes=5;
    expect(()=>generatePlan(m,start,1)).toThrow(/제한|금지/);
  }
});
