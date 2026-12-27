import { walkingLimits, walkingPreference } from './duration';
import { aerobicNotes } from '../aerobicNotes';
import type { BodyMeasurement } from '../bodyMeasurement';
import { seoulDate, validDate } from '../dates';
import { choiceProblem, choicePrompts } from '../exerciseChoicesModel';
import { trainingProfileIssues } from '../plan/constraints';
import { blankMember, factReady } from '../plan/member';
import type { Fact, Member } from '../plan/types';
import { settingsFor } from '../tools';
import { responseHold } from '../trainingResponse';
import { canonicalVisit, decodeVisit } from '../visitStorage';
import { hasVisitLimit } from './transcript';
import { signals } from './interview/extract';
import { privateInterview } from './interviewPrivacy';
import type { VisitDraft, VisitFinal } from './types';

// Only member and body are candidates for a new workspace. The question,
// place and preference are for the professional's comparison screen.
export type PlanSeed = {
  visitId:string; finalId:string; confirmedAt:string; date:string;
  member:Member; body:BodyMeasurement|null; bodyNotice?:string;
  place:string; preference:string; question:string;
  changes:string[]; holds:string[];
};

function recheck({status,value,source,confirmedAt}:Fact):Fact {
  return {status:status==='conflict'?'conflict':'unknown',value,source,confirmedAt};
}

function caps({trainingProfile:p}:Member){
  return [p?.maxAerobicMinutes??null,p?.maxResistanceSets??null,!!p?.familiarOnly];
}

function compare(a:VisitDraft,b:VisitDraft,changes:string[],holds:Set<string>){
  const x=a.member,y=b.member;
  function check(label:string,before:unknown,after:unknown,protect=false){
    if(canonicalVisit(before)===canonicalVisit(after))return;
    changes.push(label);
    if(protect)holds.add(label+' 변경을 반영해 상담을 다시 확정하세요.');
  }
  check('상담일',a.date,b.date);
  check('방문 이유·질문',[a.reason,a.question],[b.reason,b.question]);
  check('나이',x.age,y.age,true);
  check('활동·경험',[x.activity,x.experience,x.information],[y.activity,y.experience,y.information],true);
  check('가능 시간',x.minutes,y.minutes,true);
  check('장소·선호',[a.place,a.preference],[b.place,b.preference]);
  check('장비·대여 조건',[x.equipment,x.tools,x.inventory],[y.equipment,y.tools,y.inventory]);
  check('운동 선호·제외',x.exerciseChoices,y.exerciseChoices,true);
  check('운동 상한',caps(x),caps(y),true);
  check('불편·건강 상태',x.health,y.health,true);
  check('운동 제한',x.restrictions,y.restrictions,true);
  check('재활 조건',x.rehab,y.rehab,true);
  check('측정 자료',[a.body,a.selectedMetrics],[b.body,b.selectedMetrics]);
  check('행동·합의',a.actions,b.actions);
  check('상담 요점·추가 확인',[a.summary,a.nextCheck,a.publicFacts],[b.summary,b.nextCheck,b.publicFacts]);
  if(!changes.length && canonicalVisit(a)!==canonicalVisit(b))changes.push('기타 상담 기록');
}

function checkHolds(d:VisitDraft,holds:Set<string>,confirmedOn:string){
  const m=d.member;
  if(d.handoff.active)holds.add('중단·인계 중에는 기간 계획을 시작할 수 없습니다.');
  if([m.information,m.health,m.restrictions].some(f=>f.status==='conflict' ||
      (f.status==='not_applicable' && f.value.trim())))
    holds.add('상충하는 활동·건강·운동 제한 기록을 먼저 정정하세요.');
  if(m.rehab || m.goal==='rehab')holds.add('재활 프로토콜과 허용 범위는 기간 계획에서 별도로 확인해야 합니다.');
  const context=[d.question,d.reason,d.preference,d.place];
  const notes=[d.summary,d.nextCheck,d.publicFacts??'',d.teachBack,
    ...d.actions.flatMap(a=>[a.fieldCheck,a.holdReason])];
  // A restriction buried in text that won't be copied must not disappear
  // merely because a different field has a newer clearance.
  if(!factReady(m.information,false,confirmedOn))context.push(m.information.value,m.activity,m.experience);
  if(m.experienceFromMovements)context.push(m.experience);
  if(d.actions.some(a=>a.kind==='exercise' && (a.status==='held' || a.status==='declined')) ||
      [...context,...notes,m.information.value,m.health.value,m.restrictions.value]
        .some(text=>signals(text).hold || /운동(?:은|을)?(?:없이|제외|안함)/.test(text.replace(/\s/g,''))))
    holds.add('운동 보류·거절 의사를 다시 확인하세요.');
  if([...context,...notes].some(text=>{
    const clean=text.normalize('NFKC').replace(/\s/g,'');
    // Exempt only a complete, unqualified negative statement, never one
    // embedded in a longer answer, correction or unresolved history.
    if(/^(?:현재)?(?:운동제한|불편|통증)(?:이|은)?(?:없음|없습니다|없어요)[.]?$/.test(clean))return false;
    if(!clean)return false;
    const standalone={...blankMember(),activity:text};
    const normalized=text.replace(/아파트/g,'').replace(/평일\s*회비/g,'평일 이용료');
    return (context.includes(text)?signals(normalized).safety:hasVisitLimit(text)) || /제외|상한|할수없|못함|생략/.test(clean) ||
      choicePrompts(standalone).some(p=>p.kind!=='prefer') || aerobicNotes(standalone).length>0;
  }))
    holds.add('상담 문구에 있는 불편·제한 단서를 건강 기록과 대조하세요.');
  if(walkingLimits(d).length || walkingPreference(d.preference)?.cap!=null)
    holds.add('상담의 걷기 시간 제한을 먼저 확인하세요. 1회 걷기 조건은 기간 계획의 유산소 전체에 적용할 수 없습니다.');
  if(m.exerciseChoices?.length && choiceProblem(m))
    holds.add('운동 선호·제외의 출처와 적용 기간, 상충 여부를 대조하세요.');
  if(m.trainingProfile?.familiarOnly || m.trainingProfile?.resistanceRecords?.some(row=>responseHold(m,row.cardId,'')))
    holds.add('기존 수행 기록에 연결된 운동 조건과 보류 여부를 다시 확인하세요.');
  if(m.minutes!=null && (!Number.isInteger(m.minutes) || m.minutes<1 || m.minutes>240))
    holds.add('회당 가능 시간의 값과 단위를 대조하세요.');
}

function privateGear(m:Member) {
  const settings=(tools:Member['tools'])=>Object.values(tools??{}).some(v=>typeof v==='string' && privateValue(v));
  return m.equipment.some(privateValue) || settings(m.tools) ||
    m.inventory?.places.some(p=>privateValue(p.name) || p.items.some(i=>
      privateValue(i.equipment) || privateValue(i.detail??'') || settings(i.tools)));
}

export function pendingPlanFacts(m:Member){
  if(privateGear(m))return '장소와 장비 설정에서 식별 정보와 내부 메모를 분리하세요.';
  for(const fact of [m.information,m.health,m.restrictions]){
    if(fact.status==='not_applicable' && fact.value.trim())return '해당 없음과 기록한 내용이 함께 있습니다. 상태와 내용을 다시 확인하세요.';
    if(privateValue(fact.value) || privateValue(fact.source))return '내용과 출처에서 식별 정보와 내부 메모를 분리하세요.';
  }
  if(privateValue(m.activity) || privateValue(m.experience))return '활동과 경험에서 식별 정보와 내부 메모를 분리하세요.';
}

const privateValue=(text:string)=>privateInterview(text) || /별칭|닉네임|별명/.test(text.replace(/\s/g,''));

export function planSeed(final:VisitFinal,current:VisitDraft):PlanSeed {
  // A new Member has no nullable goal. Its initial selector value is not a
  // confirmed goal. Leave the schedule and all approvals unset for intake.
  const member=blankMember();
  const seed:PlanSeed={visitId:final.visitId,finalId:final.id,confirmedAt:final.confirmedAt,
    date:final.draft.date,member,body:null,place:'',preference:'',question:'',changes:[],holds:[]};
  const d=final.draft,m=d.member;
  if(current.id!==final.visitId || d.id!==current.id){
    seed.holds.push('같은 상담의 확정판을 선택하세요.');
    return seed;
  }
  try {
    // Reuse the archive checks for the immutable review key, selected
    // measurements, exercise statuses and their relationship to this visit.
    decodeVisit({version:1,draft:d,entries:[{final,receipt:null}],handoffAt:null},d.id);
  }catch{
    seed.holds.push('상담 확정판과 원래 확인한 자료가 일치하지 않습니다.');
    return seed;
  }
  const confirmedOn=seoulDate(new Date(final.confirmedAt));
  const holds=new Set<string>();
  if(!validDate(d.date) || d.date>confirmedOn)holds.add('상담일과 확정일을 대조하세요.');
  compare(d,current,seed.changes,holds);
  checkHolds(d,holds,confirmedOn);
  checkHolds(current,holds,confirmedOn);
  for(const key of ['health','restrictions'] as const){
    if(privateValue(m[key].value) || privateValue(m[key].source))holds.add('건강·제한 기록에서 식별 정보를 분리한 뒤 다시 확인하세요.');
    else member[key]=recheck(m[key]);
  }
  if(m.age!=null && Number.isInteger(m.age) && m.age>=0 && m.age<=120)member.age=m.age;
  if(m.minutes!=null && m.minutes>=1 && m.minutes<=240)member.minutes=m.minutes;
  if([m.information.value,m.information.source,m.activity,m.experience].some(privateValue)){
    holds.add('활동·경험에서 식별 정보를 분리한 뒤 다시 확인하세요.');
  }else if(factReady(m.information,false,confirmedOn)){
    member.information=recheck(m.information);
    member.activity=m.activity;
    if(!m.experienceFromMovements)member.experience=m.experience;
    if(!m.inventory){
      member.equipment=[...m.equipment];
      for(const item of m.equipment){
        const tools=settingsFor(item,m.tools);
        if(tools){
          delete tools.anchorRecord;
          member.tools={...member.tools,...tools};
        }
      }
    }
  }else if(m.information.status==='conflict')member.information=recheck(m.information);
  if(privateGear(member)){
    member.equipment=[];delete member.tools;
    holds.add('장비 설정에서 식별 정보와 내부 메모를 분리한 뒤 다시 확인하세요.');
  }
  if(m.exerciseChoices?.length){
    // Rebuild the link only from a verified field that survived the allowlist.
    // Never copy a consultation memo or extend its original dates.
    const prompts=choicePrompts(member);
    member.exerciseChoices=m.exerciseChoices.map(({cardId,kind,from,to,memo})=>{
      const link=prompts.find(p=>!p.medical && p.cardId===cardId && p.kind===kind &&
        memo?.field===p.memo.field && memo.quote===p.memo.quote && memo.raw===p.memo.raw);
      return {cardId,kind,from,to,...(link?{memo:link.memo}:{})};
    });
  }
  const p=m.trainingProfile;
  if(p && (p.maxAerobicMinutes!=null || p.maxResistanceSets!=null)){
    member.trainingProfile={familiarResistanceIds:[],aerobicCardId:null,
      maxAerobicMinutes:p.maxAerobicMinutes,maxResistanceSets:p.maxResistanceSets};
    if(trainingProfileIssues(member.trainingProfile).length)holds.add('상담에서 확인한 시간·세트 상한을 대조하세요.');
  }
  if(d.selectedMetrics.length!==(final.body?.values.length??0))
    holds.add('선택한 지표와 확정판의 측정값을 대조하세요.');
  else if(final.body){
    const {conditions,device,confirmedBy,values}=final.body;
    if([conditions,device,confirmedBy,...values.map(v=>v.region)].some(privateValue))
      seed.bodyNotice='식별 정보가 섞인 측정 자료는 옮기지 않습니다.';
    else if(final.body.measuredOn>d.date ||
        final.body.measuredOn>seoulDate(new Date(final.body.confirmedAt)) ||
        Date.parse(final.body.confirmedAt)>Date.parse(final.confirmedAt))
      seed.bodyNotice='측정일과 확인일을 대조할 수 없어 측정 자료를 제외했습니다.';
    else seed.body=structuredClone(final.body);
  }
  for(const key of ['place','preference','question'] as const){
    if(!signals(d[key]).privateNote)seed[key]=d[key];
  }
  seed.holds=[...holds];
  return seed;
}
