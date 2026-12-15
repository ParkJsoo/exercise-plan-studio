import {
  applyAlternative, blankMember, finalizePlan, generatePlan, proposeAlternatives, reviewIsCurrent, reviewPlan,
  type AllowedExercise, type Goal, type Member, type Plan,
} from '../../src/studio/model';
import { newVisit, suggestVisitActions } from '../../src/studio/visitModel';

export const date='2026-12-10', start='2026-12-14';
const names={walk:'걷기',cycle:'고정식 자전거',squat:'맨몸 스쿼트',bridge:'힙 브리지',
  'machine-leg-press':'머신 레그 프레스','machine-seated-row':'머신 시티드 로우'};
type Movement=keyof typeof names;
export function member(exerciseId:Movement,level=0,goal:Goal='rehab',days=[1]):Member {
  const fact={status:'confirmed' as const,source:'합성 면담',confirmedAt:date,value:'현장 대조'};
  const row:AllowedExercise={exerciseId,role:'required',restSeconds:0,intensity:'합성 확인 강도',
    instructions:'지시 범위만',load:'합성 부하',adjustment:'불편 시 중단',
    ...(['walk','cycle'].includes(exerciseId)?{minutes:6+level,minMinutes:1}:{sets:2+level,reps:6+level})};
  return {...blankMember(),age:36,goal,daysPerWeek:days.length,availableWeekdays:days,minutes:40,
    equipment:['의자','자전거','레그 프레스 머신','시티드 로우 머신'],experience:'동작 확인',activity:'합성 활동',
    information:fact,health:{...fact},restrictions:{...fact,status:'not_applicable',value:''},
    rehab:{...fact,protocol:'합성 지시',version:'A',stage:'합성 구간 A',functionalStatus:'동작 확인',restrictions:'허용 목록만',
      progression:'담당자 재확인',confirmedBy:'합성 담당자',maxSessionsPerWeek:days.length,sessionsPerWeek:days.length,allowed:[row]}};
}

export type Decision=(step:string,expected:boolean,actual:boolean,detail?:string)=>void;
function attempt(action:()=>unknown,expected:RegExp) {
  try {action();return {ok:true,detail:''};}
  catch(error) {
    if(!(error instanceof Error) || error.constructor!==Error || !expected.test(error.message)) throw error;
    return {ok:false,detail:error.message};
  }
}

export function checkPlan(m:Member,p:Plan,allow:boolean,step:string,record:Decision,reason:RegExp) {
  const generated=attempt(()=>generatePlan(m,p.startDate,p.weeks),reason);
  record(step+'-generate',allow,generated.ok,generated.detail);
  const review=reviewPlan(m,p),block=review.findings.find(f=>f.blocking);
  record(step+'-review',allow,!block,block && JSON.stringify(block));
  const final=attempt(()=>finalizePlan(m,p,{...review,findings:[]},'합성 담당자'),/^충돌·필수 정보 부족/);
  record(step+'-finalize',allow,final.ok,final.detail);
}

function exact(plan:Plan,row:AllowedExercise,count:number) {
  return plan.sessions.length===count && plan.sessions.every(s=>{
    const [ex]=s.exercises;
    return s.exercises.length===1 && ex.cardId===row.exerciseId && ex.minutes===(row.minutes??null) &&
      ex.sets===(row.sets??null) && ex.reps===(row.reps??null);
  });
}

export function* profiles() {
  for(const goal of ['fitness','strength','hypertrophy','body_composition','rehab'] as const)
    for(const id of Object.keys(names) as Movement[])
      for(const days of [[1],[1,4],[1,3,5]])
        for(const weeks of [1,2,4])
          for(const level of [0,1,2,3]) yield {goal,id,days,weeks,level};
}
type Profile=ReturnType<typeof profiles> extends Generator<infer P>?P:never;
export function longitudinal({goal,id,days,weeks,level}:Profile,record:Decision) {
  const m=member(id,level,goal,days),p=generatePlan(m,start,weeks),before=reviewPlan(m,p);
  const order=m.rehab!.allowed[0],count=weeks*days.length;
  record('initial-dose',true,exact(p,order,count));
  const saved=finalizePlan(m,p,before,'합성 담당자'),initial=JSON.stringify(saved);
  const actions=(subject:Member)=>suggestVisitActions({...newVisit(date,{member:subject}),
    reason:'짧은 운동 상담',question:'어디에서 시작할까요?'});
  record('visit-control',true,actions({...m,rehab:null,goal:'fitness'}).some(a=>!!a.cardId));
  const held=actions(m);
  record('visit-action',false,held.some(a=>!!a.cardId));
  record('visit-check',true,held.some(a=>a.rationale.includes('재활')));
  for(const status of ['unknown','conflict'] as const) {
    const pending=structuredClone(m);
    pending.rehab!.status=status;
    checkPlan(pending,p,false,status,record,/프로토콜 확인 상태/);
  }
  const stop=structuredClone(m);
  stop.rehab!.functionalStatus=names[id]+' 금지';
  checkPlan(stop,p,false,'stop',record,/금지/);
  const changed=structuredClone(m),next=changed.rehab!.allowed[0];
  changed.rehab!.stage='합성 구간 B';
  record('new-stage-current',false,reviewIsCurrent(before,changed,p));
  changed.rehab!.version='B';
  if(order.minutes) {
    next.minutes=order.minutes-1;
    const [candidate]=proposeAlternatives(m,p,{scope:'session',sessionId:p.sessions[0].id,reason:'시간 단축',
      goal:'허용 범위 유지',targetMinutes:next.minutes});
    record('shorten',true,!!candidate && applyAlternative(m,p,candidate).sessions[0].exercises[0].minutes===next.minutes);
    if(candidate) record('reuse-alternative',false,attempt(()=>applyAlternative(changed,p,candidate),/^대안 생성 뒤/).ok);
  } else next.reps=order.reps!-1;
  record('reuse-review',false,attempt(()=>finalizePlan(changed,p,before,'합성 담당자'),/^회원 정보나 계획이 바뀌었습니다/).ok);
  record('outdated-dose',false,!reviewPlan(changed,p).findings.some(f=>f.blocking));
  const fresh=generatePlan(changed,start,weeks);
  const updated=finalizePlan(changed,fresh,reviewPlan(changed,fresh),'합성 담당자');
  record('reconfirmed-dose',true,exact(updated.plan,next,count) && updated.member.rehab!.version==='B');
  m.rehab!.allowed.length=0;
  record('preserve-history',true,initial===JSON.stringify(saved));
}
