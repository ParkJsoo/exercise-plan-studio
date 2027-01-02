import { expect, test } from '@playwright/test';
import { stock } from '../src/studio/inventory';
import { MACHINE_EQUIPMENT,makeExercise,movementReasons,blankMember,generatePlan,reviewPlan,sessionMinutes,type Member,type Session } from '../src/studio/model';

const start='2026-12-14';
const fact={status:'confirmed' as const,confirmedAt:start,source:'합성 기록',value:'장소 확인'};
const prefer=(cardId:string)=>({cardId,kind:'prefer' as const,from:'',to:''});
const lifts=(s:Session)=>s.exercises.filter(e=>e.kind==='resistance');
function oneDay(goal:Member['goal']):Member {
  return {...blankMember(),age:35,goal,daysPerWeek:1,minutes:45,availableWeekdays:[1],equipment:['맨몸',...MACHINE_EQUIPMENT],
    experience:'실내 운동',activity:'주간 기록',recentWeekEnd:start,recentSessions:1,recentResistanceDays:1,
    information:fact,health:fact,restrictions:{...fact,status:'not_applicable',value:''},
    exerciseChoices:[prefer('machine-leg-press')],
    trainingProfile:{familiarOnly:false,familiarResistanceIds:['machine-chest-press','machine-seated-row','bird-dog'],
      aerobicCardId:null,maxResistanceSets:null,maxAerobicMinutes:null}};
}
function twoPlaces(goal:Member['goal']):Member {
  const m=oneDay(goal);
  m.trainingProfile!.familiarResistanceIds=['machine-hip-thrust','squat','wall-push','bird-dog','bridge'];
  return {...m,daysPerWeek:2,recentSessions:2,recentResistanceDays:2,availableWeekdays:[1,4],equipment:[],
    exerciseChoices:[prefer('machine-hip-thrust')],inventory:{weekly:['gym','home'],places:[
      {id:'gym',name:'센터',complete:true,items:[stock('힙 쓰러스트 머신'),stock('벽')]},
      {id:'home',name:'집',complete:true,items:[stock('벽')]},
    ]}};
}
function sessions(m:Member,weeks=8){
  const p=generatePlan(m,start,weeks);
  expect(p.sessions.every(s=>sessionMinutes(s)<=m.minutes!)).toBe(true);
  expect(reviewPlan(m,p).findings.filter(f=>f.blocking)).toEqual([]);
  return p.sessions;
}

for(const goal of ['strength','hypertrophy'] as const){
  test(goal+' · 주 1회라도 세 가지 시연 목적이 전체 기간의 하체 운동을 밀어내지 않는다',()=>{
    const m=oneDay(goal);
    for(const weeks of [4,8]){
      const rows=sessions(m,weeks);
      expect(lifts(rows[0]).map(e=>e.cardId)).toEqual(m.trainingProfile!.familiarResistanceIds);
      for(const purpose of ['하체 밀기','상체 밀기','상체 당기기','몸통 조절']){
        expect(rows.flatMap(lifts).filter(e=>e.purpose===purpose)).toHaveLength(weeks*3/4);
      }
    }
    m.trainingProfile!.familiarOnly=true;
    expect(sessions(m).flatMap(lifts).every(e=>m.trainingProfile!.familiarResistanceIds.includes(e.cardId))).toBe(true);
  });

  test(goal+' · 주 1회 10분 계획에서 같은 종목 구성은 순서와 세트 수를 유지한다',()=>{
    const m=oneDay(goal);
    m.minutes=10;
    for(const ids of [m.trainingProfile!.familiarResistanceIds,['bird-dog']]){
      m.trainingProfile!.familiarResistanceIds=ids;
      const rows=sessions(m);
      const prior=new Map<string,string[]>();
      for(const s of rows) {
        const key=lifts(s).map(e=>e.cardId).sort().join(',');
        const ordered=lifts(s).map(e=>e.cardId+' '+e.sets+'세트');
        if(prior.has(key))expect(ordered,s.date).toEqual(prior.get(key));
        prior.set(key,ordered);
      }
      expect(prior.size).toBe(4);
      expect(rows.map(s=>lifts(s).reduce((sum,e)=>sum+e.sets!,0))).toEqual(Array(8).fill(3));
    }
  });

  test(goal+' · 비연속 두 장소에서 시연한 선호 머신을 쓸 수 있는 날에 하체 목적을 맞바꾼다',()=>{
    const m=twoPlaces(goal);
    for(const weekly of [['gym','home'],['home','gym']]){
      m.inventory!.weekly=weekly;
      for(const exclude of [false,true]) {
        m.exerciseChoices=[prefer('machine-hip-thrust')];
        if(exclude)m.exerciseChoices.push({cardId:'bridge',kind:'exclude',from:'',to:''});
        const rows=sessions(m);
        for(const s of rows){
          expect(lifts(s).map(e=>e.cardId)).toEqual(expect.arrayContaining([s.placeId==='gym'?'machine-hip-thrust':'squat']));
          expect(lifts(s).some(e=>e.cardId==='bridge')).toBe(false);
        }
      }
    }
  });
}

test('장소를 조정해도 제외일과 대여 기한, 세트 상한 및 확인 동작 범위는 지킨다',()=>{
  const m=twoPlaces('strength');
  m.trainingProfile!.maxResistanceSets=1;
  m.minutes=12;
  m.exerciseChoices=[{...prefer('machine-hip-thrust'),kind:'unable',from:start,to:start},
    {...prefer('machine-hip-thrust'),from:'2026-12-21',to:'2027-02-01'}];
  Object.assign(m.inventory!.places[0].items[0],{access:'received',start,end:'2026-12-28'});
  const rows=sessions(m);
  expect(rows.flatMap(lifts).every(e=>e.sets===1)).toBe(true);
  expect(rows.filter(s=>lifts(s).some(e=>e.cardId==='machine-hip-thrust')).map(s=>s.date)).toEqual(['2026-12-21','2026-12-28']);
  m.trainingProfile!.familiarOnly=true;
  m.trainingProfile!.familiarResistanceIds=['squat','bridge','wall-push'];
  expect(sessions(m).flatMap(lifts).every(e=>m.trainingProfile!.familiarResistanceIds.includes(e.cardId))).toBe(true);
});

for (const goal of ['fitness','body_composition'] as const) {
  test(goal+' · 주 1회 첫 구성은 유지하고 하체를 순환해도 유산소 순서와 상한을 지킨다',()=>{
    const m=oneDay(goal);
    Object.assign(m.trainingProfile!,{aerobicCardId:'walk',maxAerobicMinutes:9,maxResistanceSets:1});
    for (const weeks of [4,8]) {
      const rows=sessions(m,weeks);
      expect(lifts(rows[0]).map(e=>e.cardId)).toEqual(m.trainingProfile!.familiarResistanceIds);
      expect(lifts(rows[1]).some(e=>e.cardId==='machine-leg-press')).toBe(true);
      for(const purpose of ['하체 밀기','상체 밀기','상체 당기기','몸통 조절'])
        expect(rows.flatMap(lifts).filter(e=>e.purpose===purpose)).toHaveLength(weeks*3/4);
      for (const row of rows) {
        expect(row.exercises[goal==='fitness'?4:1]).toMatchObject({cardId:'walk',minutes:9});
        expect(lifts(row).every(e=>e.sets===1)).toBe(true);
      }
    }
    m.minutes=11;
    expect(sessions(m).every(s=>s.exercises.some(e=>e.cardId==='walk' && e.minutes!>0))).toBe(true);
  });

  test(goal+' · 주 1회 합의와 확인 목록 한정을 지키고 누락 목적과 선호를 선택 검토로 남긴다',()=>{
    const m=oneDay(goal);
    Object.assign(m.trainingProfile!,{startAerobicMinutes:7,aerobicCardId:'walk'});
    const fixed=sessions(m);
    expect(fixed.every(s=>s.exercises.some(e=>e.cardId==='walk' && e.minutes===7))).toBe(true);
    expect(fixed.flatMap(lifts).some(e=>e.cardId==='machine-leg-press')).toBe(false);
    m.trainingProfile!.familiarOnly=true;
    const p=generatePlan(m,start,8);
    const review=reviewPlan(m,p);
    expect(review.findings).toContainEqual(expect.objectContaining({title:'하체 운동은 현재 초안에 없음',blocking:false}));
    expect(review.findings).toContainEqual(expect.objectContaining({title:'선호 운동 미배정',blocking:false,detail:expect.stringMatching(/레그 프레스.*확인한 동작/)}));
    expect(review.findings.filter(f=>f.blocking)).toEqual([]);
    expect(p.sessions.flatMap(lifts).every(e=>m.trainingProfile!.familiarResistanceIds.includes(e.cardId))).toBe(true);
  });

  test(goal+' · 날짜별 제외와 선호 적용 기간, 장비, 편집 후 현재 회차를 대조한다',()=>{
    const m=oneDay(goal);
    m.exerciseChoices=[{...prefer('machine-leg-press'),kind:'exclude',from:start,to:'2026-12-21'},
      {...prefer('machine-leg-press'),from:'2026-12-28',to:'2026-12-28'}];
    const p=generatePlan(m,start,8);
    const leg=(s:Session)=>lifts(s).find(e=>e.cardId==='machine-leg-press');
    expect(p.sessions.slice(0,2).some(leg)).toBe(false);
    expect(leg(p.sessions[2])).toBeDefined();
    const missed=()=>reviewPlan(m,p).findings.filter(f=>f.title==='선호 운동 미배정');
    expect(missed()).toEqual([]);
    const old=leg(p.sessions[2])!;
    old.name='레그 프레스';
    expect(missed()).toEqual([]);
    old.name='다른 동작';
    expect(missed()[0]?.detail).toContain('2026-12-28');
    old.name='머신 레그 프레스';
    expect(missed()).toEqual([]);
    m.equipment=['맨몸'];
    const home=generatePlan(m,start,8);
    expect(reviewPlan(m,home).findings.find(f=>f.title==='선호 운동 미배정')?.detail).toContain('장비');
    m.exerciseChoices=[{...prefer('machine-leg-press'),from:'2027-05-01',to:'2027-05-07'}];
    expect(reviewPlan(m,home).findings.some(f=>f.title==='선호 운동 미배정')).toBe(false);
  });
}

test('회차와 전체 검토가 수기 변경한 동작과 별칭, 세부 목적을 같은 기준으로 대조한다',()=>{
  const m=oneDay('fitness');
  const plan=generatePlan(m,start,1);
  const s=plan.sessions[0];
  const leg=makeExercise('machine-leg-press');
  s.exercises=[leg];
  const missed=()=>reviewPlan(m,plan).findings.find(f=>f.title==='선호 운동 미배정');
  const why=()=>movementReasons(m,s).find(line=>line.includes('레그 프레스'));
  Object.assign(leg,{name:'레그 프레스',cardId:'custom'});
  expect(missed()).toBeUndefined();
  expect(why()).toContain('현재 포함');
  Object.assign(leg,{name:'맨몸 스쿼트',cardId:'machine-leg-press',equipment:'맨몸',purpose:'하체 밀기 (자세 중심)'});
  expect(missed()?.detail).toContain('같은 목적의 다른 동작');
  expect(why()).toContain('같은 목적 · 맨몸 스쿼트');
  leg.kind='aerobic';
  expect(missed()?.detail).toContain('해당 운동 목적이 배정되지 않음');
  expect(why()).toContain('동작 미배치');
});

test('직접 편집한 하체 저항운동도 기간 전체 목적에 포함한다',()=>{
  const m=oneDay('body_composition');
  const plan=generatePlan(m,start,1);
  const gaps=()=>reviewPlan(m,plan).findings.find(f=>f.title.includes('현재 초안에 없음'))?.title;
  for(const id of ['seated-knee','ankle-knee','chair-calf-raise','loop-steps','slider-lunge']) {
    plan.sessions[0].exercises=[makeExercise(id)];
    expect(gaps(),id).not.toContain('하체 운동');
  }
  plan.sessions[0].exercises=[makeExercise('bird-dog')];
  expect(gaps()).toContain('하체 운동');
});

for(const goal of ['fitness','body_composition'] as const) {
  test(goal+' · 8주간 선호 동작과 장비 이용일을 대조하고 유산소 순서와 상한을 유지한다',()=>{
    const m=twoPlaces(goal);
    Object.assign(m.trainingProfile!,{aerobicCardId:'walk',maxAerobicMinutes:8,maxResistanceSets:1});
    m.minutes=18;
    m.exerciseChoices=[{...prefer('machine-hip-thrust'),kind:'exclude',from:start,to:'2026-12-20'},
      {...prefer('machine-hip-thrust'),from:'2026-12-21',to:'2027-02-07'}];
    for (const weekly of [['gym','home'],['home','gym']]) {
      m.inventory!.weekly=weekly;
      const rows=sessions(m);
      for(const s of rows) {
        const expected=s.placeId==='gym' && s.date>='2026-12-21';
        expect(lifts(s).some(e=>e.cardId==='machine-hip-thrust')).toBe(expected);
        expect(lifts(s).every(e=>e.sets===1)).toBe(true);
        expect(s.exercises.at(goal==='body_composition'?1:-2)).toMatchObject({cardId:'walk',minutes:8});
      }
    }
  });
}

test('제외 기간 종료 뒤 같은 횟수로 시연한 동작은 최근에 쓰지 않은 쪽부터 순환한다',()=>{
  for(const goal of ['strength','hypertrophy','fitness','body_composition'] as const){
    const m=oneDay(goal);
    m.equipment.push('의자');
    Object.assign(m.trainingProfile!,{familiarOnly:true,familiarResistanceIds:['squat','chair-squat']});
    m.exerciseChoices=[{...prefer('squat'),kind:'exclude',from:start,to:start}];
    const ids=sessions(m).map(s=>lifts(s)[0].cardId);
    expect(ids).toEqual(goal==='strength'?['chair-squat',...Array(7).fill('squat')]:Array(4).fill(['chair-squat','squat']).flat());
  }
});
