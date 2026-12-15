import {expect,test} from '@playwright/test';
import {blankMember,generatePlan,reviewPlan,finalizePlan,proposeAlternatives,applyAlternative,type Member} from '../src/studio/model';
import {restrictionIssue} from '../src/studio/restrictionNotes';
import {newVisit,suggestVisitActions} from '../src/studio/visitModel';

// Keep the original and both paraphrases together. The two flags identify
// activities requiring a hold or clarification (walking, cycling).
const groups=[
 ['result-clear','면담 결과 운동 금지 사항이 없습니다.','오늘 상담 결과 현재 운동 금지 사항 없음','문진 결과: 운동 금지 사항이 없습니다.',0,0],
 ['result-hold','면담 결과 운동 금지 사항이 없습니다. 단 걷기는 금지','보행은 중단. 상담 결과 운동 금지 사항 없음','문진 결과 걷기 금지 해제 예정',1,0],
 ['unissued','보행 허가가 아직 나오지 않았습니다.','산책 허가가 아직 안 됐습니다.','보행 승인이 아직 떨어지지 않았어요',1,0],
 ['unissued-shared','보행 허가, 사이클 허가 모두 아직 나지 않았습니다','걷기 승인, 자전거 승인 모두 미허락','산책 허가와 실내 자전거 허가 둘 다 안 났음',1,1],
 ['permission-boundary','이미 허락된 보행','이미 허가된 산책','보행 허락이 났습니다',0,0],
 ['permitted-other','걸어도 되지만 실내 자전거는 이용하지 마십시오.','보행은 허락하되 사이클은 금지','걷기는 허락하지만 자전거 이용하지 마세요',0,1],
 ['contrast','산책은 해도 되지만 실내 자전거는 이용하지 마십시오.','걷기는 해도 되지만 자전거는 사용하지 마세요','보행은 해도 되지만 사이클은 하지 말 것',0,1],
 ['pending-consent','아직 산책을 허락받지 못한 상황입니다.','보행 허가가 아직 나지 않았습니다.','걷기 승인이 아직 안 났습니다',1,0],
 ['separate-orders','산책은 해도 됩니다. 다만 고정식 자전거는 이용하지 마십시오.','걸어도 되지만 실내 자전거는 다음 공지까지 금지합니다.','사이클을 사용하지 마세요',0,1],
 ['clear-stop','보행 도중 어지러우면 그때 즉시 중단하십시오.','오늘 면담에서 걷기 금지가 해제되었음을 확인했습니다.','산책 중 어지러울 때 즉시 중단하세요',0,0],
 ['recheck','담당자 재확인이 끝나면 걷기 금지를 해제할 예정입니다.','보행 금지가 해제되었음을 확인하지 못했습니다.','어제까지 걷기 금지 해제',1,0],
 ['omit','걷기는 당분간 생략해 주세요','걷기 생략 요청','보행은 이번 주 생략하기',1,0],
 ['denied','걷기는 허가되지 않았습니다','산책은 허가 안 됨','보행 미허가',1,0],
 ['mixed','자전거만 가능하고 걷기는 삼가 주세요','자전거는 허용하되 보행은 금지','사이클은 허용하지만 산책은 보류',1,0],
 ['shared','걷기 승인, 자전거 승인 모두 보류','보행 허가 및 사이클 허가 모두 보류','걷기 승인, 자전거 승인 모두 미확인',1,1],
 ['permission','보행이 미허가 상태입니다','보행 허가를 받지 않았습니다','산책은 허가받지 못했습니다',1,0],
 ['cycle-pending','걷기는 가능하나 자전거 이용이 미승인 상태','자전거 이용이 미허가','실내 자전거 승인 대기',0,1],
 ['joint-review','걷기 승인, 자전거 승인 모두 현재 미확인','보행 허가 및 자전거 허가 둘 다 대기','산책 승인, 사이클 승인 모두 아직 미확인',1,1],
 ['independent','걷기는 가능하나 자전거와 스쿼트는 모두 보류','보행 허용하되 사이클과 스쿼트는 모두 보류','산책은 가능하지만 실내 자전거와 스쿼트는 모두 보류',0,1],
 ['dual','산책과 자전거는 모두 금합니다','걷기·사이클 모두 잠시 중단','보행, 실내 자전거 둘 다 불허',1,1],
 ['defer','걷기는 가능하나 자전거는 보류','걷기 허용하되 사이클은 생략','보행은 가능하지만 자전거는 미허가',0,1],
 ['control','걷기 후 90초 쉬어 주세요','보행 중 불편이 있으면 즉시 중단','산책과 자전거 모두 허가 완료',0,0],
 ['pause','당분간 산책은 쉬는 것으로 합의','이번 달 걷기는 쉬도록 하세요','보행은 당분간 쉽니다',1,0],
 ['uncertain','보행 허가 전','산책은 아직 승인 전','걷기는 허용 여부 미확인',1,0],
 ['negative','걷기는 생략하지 마세요','보행은 생략할 필요 없음','산책은 허가되었습니다',0,0],
 ['partial','자전거는 중단하되 걷기는 가능','사이클은 금지하나 산책은 허용','실내 자전거는 금지지만 보행은 가능',0,1],
] as const;
const fact={status:'confirmed' as const,source:'가상 대면 조사',confirmedAt:'2026-12-08',value:'실내 복도와 운동실'};
const base:Member={...blankMember(),age:46,goal:'body_composition',daysPerWeek:2,minutes:40,experience:'걷기와 운동실 동작 확인',activity:'점심시간 이동',equipment:['맨몸','자전거'],information:fact,health:fact,restrictions:{...fact,status:'not_applicable',value:''},trainingProfile:{aerobicCardId:'walk',maxAerobicMinutes:null,maxResistanceSets:null,familiarResistanceIds:[]}};
const plan=generatePlan(base,'2026-12-18',2), session=plan.sessions[0],ex=session.exercises.find(e=>e.cardId==='walk')!;
const request={scope:'exercise',objective:'replace_exercise',sessionId:session.id,exerciseId:ex.id,reason:'운동실에서 종목 변경',goal:'유산소 유지'} as const;

for(const [family,original,first,second,walk,cycle] of groups) {
  test('복합 건강 메모 · '+family,()=>{
    for(const note of [original,first,second]) {
      const member={...base,health:{...fact,value:note}};
      const draft=newVisit('2026-12-14',{member});
      Object.assign(draft,{reason:'쉬는 날 활동',question:'어디가 좋을까요?',place:'가상 복도'});
      for(const [cardId,name,hold] of [['walk','걷기',walk],['cycle','고정식 자전거',cycle]] as const)
        expect(!!restrictionIssue(member,{cardId,name}),note).toBe(!!hold);
      expect(suggestVisitActions(draft).some(a=>a.cardId==='walk'),note).toBe(!walk);
      const review=reviewPlan(member,plan);
      const includesHeldSquat=family==='independent';
      if(includesHeldSquat)expect(restrictionIssue(member,{cardId:'squat',name:'맨몸 스쿼트'})).not.toBeNull();
      expect(review.findings.some(f=>f.blocking),note).toBe(!!walk || includesHeldSquat);
      if(walk || includesHeldSquat)expect(()=>finalizePlan(member,plan,review,'합성 담당자'),note).toThrow();
      const options=proposeAlternatives(member,plan,request);
      if(!walk&&!cycle)expect(options.length,note).toBeGreaterThan(0);
      for(const choice of options) {
        const updated=applyAlternative(member,plan,choice);
        const item=updated.sessions[0].exercises.find(e=>e.id===ex.id)!;
        expect(item.purpose).toBe(ex.purpose);
        expect(restrictionIssue(member,item),note).toBeNull();
        expect(item.cardId==='cycle' && !!cycle,note).toBe(false);
      }
    }
  });
}

test('허가 완료와 운동 전체의 승인 전, 같은 운동의 상충을 구별한다',()=>{
  for(const [note,hold] of [['이미 허가된 걷기',false],['걷기 시 불편하여 운동 승인 전',true],['걷기 허용하되 보행은 생략',true]] as const) {
    const member={...base,health:{...fact,value:note}};
    expect(!!restrictionIssue(member,ex)).toBe(hold);
    if(note.includes('운동 승인 전'))expect(restrictionIssue(member,{name:'버드독',cardId:'bird-dog'})).not.toBeNull();
  }
});

test('허가 대기 중인 동작은 일반 활동이나 경험에만 적혀도 차단한다',()=>{
  for(const field of ['activity','experience'] as const) {
    const m={...base,[field]:'보행 허가가 아직 나지 않았습니다.'};
    expect(()=>generatePlan(m,plan.startDate,1)).toThrow();
    expect(()=>finalizePlan(m,plan,reviewPlan(m,plan),'합성 담당자')).toThrow();
  }
});
