import {expect,test} from '@playwright/test';
import {blankMember,finalizePlan,generatePlan,reviewIsCurrent,reviewPlan,type Member} from '../src/studio/model';
import {doseOptions,type ResistanceRecord} from '../src/studio/resistanceDose';
import {emptyResponse,responseHold,responseProposal} from '../src/studio/trainingResponse';

const period={startDate:'2026-12-14',weeks:2};
function scenario() {
  const fact={value:'합성 관찰',source:'합성 기록',confirmedAt:period.startDate,status:'confirmed' as const};
  const m:Member={...blankMember(),age:35,daysPerWeek:2,minutes:40,goal:'strength',equipment:['맨몸'],
    experience:'동작 시연',activity:'주간 기록',information:fact,health:{...fact},
    restrictions:{...fact,status:'not_applicable',value:''},recentWeekEnd:period.startDate,recentSessions:2,recentResistanceDays:2,
    trainingProfile:{familiarOnly:true,familiarResistanceIds:['squat'],aerobicCardId:null,maxResistanceSets:null,maxAerobicMinutes:null}};
  const dose={sets:2,reps:8,restSeconds:120};
  const row:ResistanceRecord={cardId:'squat',equipmentKey:doseOptions(m,'squat')[0].key,performedOn:'2026-12-12',
    source:'합성 시연',observed:dose,start:{...dose},response:{...emptyResponse(),rpe:6,targetRpe:6,rir:3,targetRir:3,
      fatigue:'usual',pain:'none',recovery:'ready',completed:true,sameLoad:true,checkedOn:period.startDate}};
  m.trainingProfile!.resistanceRecords=[row];
  return {m,row};
}

test('건강 메모가 뒤늦게 보고한 새 통증과 악화를 초안·재검토·확정에서 대조한다',()=>{
  const {m,row}=scenario();
  const p=generatePlan(m,period.startDate,period.weeks);
  const initial=reviewPlan(m,p);
  const previous=finalizePlan(m,p,initial,'합성');
  for (const value of ['맨몸 스쿼트 후 통증이 어제보다 심해졌습니다','맨몸 스쿼트 후 통증이 점점 심해집니다',
    '지난주부터 맨몸 스쿼트 후 통증이 점점 심해집니다','지난달부터 맨몸 스쿼트 후 통증이 계속 악화되고 있습니다',
    '지난주 이후 맨몸 스쿼트 후 새로 무릎 통증을 호소합니다',
    '통증이 심해진다면 중단. 지난주부터 맨몸 스쿼트 후 통증이 많이 심해졌습니다',
    '맨몸 스쿼트 후 통증이 많이 심해짐','맨몸 스쿼트 후 새로 무릎 통증을 호소합니다',
    '맨몸 스쿼트 후 통증이 지난번보다 더 악화되었습니다','통증 없음. 맨몸 스쿼트 후 통증이 점점 더 증가함']) {
    m.health.value=value;
    expect(responseProposal(m,row,period).kind,value).toBe('hold');
    expect(responseHold(m,row.cardId,'맨몸 스쿼트'),value).toBeTruthy();
    expect(()=>generatePlan(m,period.startDate,period.weeks),value).toThrow(/통증 변화/);
    expect(reviewIsCurrent(initial,m,p)).toBe(false);
    const review=reviewPlan(m,p);
    expect(review.findings.some(f=>f.blocking && f.detail.includes('통증 변화')),value).toBe(true);
    expect(()=>finalizePlan(m,p,{...review,findings:[]},'합성'),value).toThrow();
  }
  expect(previous.member.health.value).toBe('합성 관찰');
});

test('가정·부정 문구만으로 합의한 시작량의 확정을 막지 않는다',()=>{
  const {m,row}=scenario();
  for(const value of ['통증이 점점 심해진다면 즉시 중단','통증이 어제보다 심해지지는 않았습니다',
    '새로 무릎 통증을 호소한 적 없습니다','새로 무릎 통증을 호소한 적이 없습니다',
    '지난주부터 힙 브리지 후 통증이 점점 심해집니다','통증이 계속 악화된다면 재확인',
    '새로 무릎 통증을 호소한다면 중단','지난주부터 맨몸 스쿼트 후 통증이 더 심해진 적은 없습니다']){
    m.health.value=value;
    expect(responseProposal(m,row,period).kind,value).toBe('maintain');
    const plan=generatePlan(m,period.startDate,period.weeks);
    expect(finalizePlan(m,plan,reviewPlan(m,plan),'합성').plan.sessions,value).toHaveLength(4);
  }
});

test('비교 표현만으로 조건·부정·이전 기록·다른 운동에 새 통증을 부여하지 않는다',()=>{
  const {m,row}=scenario();
  for (const value of ['통증이 점점 심해지면 즉시 중단','통증이 어제보다 심해지지 않았습니다',
    '통증이 점점 심해지는지 확인','통증이 많이 악화될 경우 재확인','새로 무릎 통증을 호소하지 않음',
    '새로 무릎 통증을 호소하면 확인','지난달 통증이 많이 심해졌으나 현재는 통증 없음',
    '통증이 어제보다 심해졌다면 재확인','새로운 운동 후 기존 통증을 호소합니다',
    '힙 브리지 후 통증이 점점 심해졌습니다','맨몸 스쿼트 후 통증이 어제보다 감소함']) {
    m.health.value=value;
    expect(responseProposal(m,row,period).kind,value).toBe('maintain');
    expect(responseHold(m,row.cardId,'맨몸 스쿼트'),value).toBeUndefined();
  }
  m.health.value='맨몸 스쿼트 후 통증이 어제보다 심해졌습니다';
  m.health.confirmedAt='2026-12-13';
  expect(responseProposal(m,row,period).kind).toBe('maintain');
  const p=generatePlan(m,period.startDate,period.weeks);
  expect(finalizePlan(m,p,reviewPlan(m,p),'합성').plan.sessions).toHaveLength(4);
  row.response!.pain='worse';
  expect(responseProposal(m,row,period).kind).toBe('hold');
});
