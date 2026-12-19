import { draftPriority, supportsMixedPriority } from './priority';
import { aerobicNoteIssue, aerobicNotes } from '../aerobicNotes';
import { addDays } from '../dates';
import { createEntryId } from '../entryId';
import { everyday } from '../everyday';
import { activeChoices, choiceIssue, choiceProblem, forbidden, preference } from '../exerciseChoicesModel';
import { placeAt, placeIssue } from '../inventory';
import { orderFor, orderGroups } from '../rehabOrders';
import { doseText, matchesRecord, priorRecords, selectedRecords } from '../resistanceDose';
import { matchesCeiling, resistanceCeiling } from '../resistanceCeiling';
import { rehabNoteFields, restrictionClauses, restrictionIssue } from '../restrictionNotes';
import { assignStock, equipmentIssues, sessionEnvironment } from '../sessionEquipment';
import { missingSettings, setupLabel, toolKeys } from '../tools';
import { hasResponse, responseIssues } from '../trainingResponse';
import { draftPatterns } from '../weekdays';
import { allowedExercise, CARDS, equipmentAvailable, machineCards, makeExercise, setupMatches } from './catalog';
import {
  draftRequestIssues, exerciseRestriction, rehabIssues, rehabLimitProblem, selectionProblem,
  trainingProfileIssues,
} from './constraints';
import { emptyPlan, weeklyCheck } from './edit';
import { confirmedRecentSessions, confirmedTraining, resistanceFrequency, weekdayProblem } from './member';
import {
  applyResponseGuidance, draftResistanceDose, exerciseIdentity, resistanceLimitKey, resistanceTotals,
  weekConditions,
} from './resistance';
import { responseRotation } from './responseRotation';
import { chooseResistance, hingeFirst, resistanceSelection, usableResistance } from './selection';
import { executionSets, exerciseMinutes, sessionMinutes, totals } from './timing';
import type { Card, Exercise, Member, Plan, Rehab, Session, TrainingProfile } from './types';

function prepareRehabGroups(member: Member, rehab: Rehab, session: Session): Exercise[][] {
  const groups=orderGroups(rehab.allowed);
  if (!groups.length) throw new Error('선택 운동만 있으면 자동 구성하지 않습니다. 직접 작성에서 사용할 지시를 선택하세요.');
  return groups.map(rows=>{
    const options:Exercise[]=[], messages:string[]=[];
    for (const row of rows) {
      const ex=assignStock(member,session,allowedExercise(row),true);
      const excluded=choiceIssue(member,session.date,ex);
      if(excluded){messages.push(excluded+' · 재활 지시와 대조하세요.');continue;}
      const issues=equipmentIssues(member,session,ex);
      if (!member.inventory && (!equipmentAvailable(member,ex.equipment) || !setupMatches(member,ex)))
        issues.push({status:'conflict',message:ex.equipment+' 사용 조건 확인'});
      if (!issues.length) { options.push(ex); continue; }
      const actual=member.inventory ? placeAt(member.inventory,session.placeId)?.items.filter(i=>i.equipment===ex.equipment)
        .map(i=>setupLabel(i.equipment,i.tools)).join(', ') : setupLabel(ex.equipment,member.tools);
      const detail=toolKeys(ex.equipment).length ? '허용 설정은 '+setupLabel(ex.equipment,ex.tools)+', 현재 환경은 '+(actual||'사용 불가')+'입니다. ' : '';
      messages.push(ex.name+' · '+detail+issues.map(p=>p.message).join(' '));
    }
    if (!options.length) {
      const purpose=rows[0].exerciseId==='step-up'?'계단 오르기':allowedExercise(rows[0]).purpose;
      throw new Error(session.date+' · '+purpose+'에 확인한 장비로 수행할 수 있는 허용 운동이 없습니다. '+messages.join(' / '));
    }
    return options;
  });
}

function orderNoteIssue(member:Member,session:Session,notes:ReturnType<typeof aerobicNotes>) {
  const timed=aerobicNoteIssue(notes,session);
  if(timed)return timed;
  for(const ex of session.exercises) {
    const issue=exerciseRestriction(member,ex,session.exercises);
    if(issue)return issue;
  }
}

// Keep every prescribed amount intact. A choice is a whole order, never a partial dose.
// Track only set totals that can still combine with a later order (e.g. left/right).
function boundedOrders(session: Session, groups: Exercise[][], member: Member,
    profile: Pick<TrainingProfile,'maxAerobicMinutes'|'maxResistanceSets'>, notes:ReturnType<typeof aerobicNotes>) {
  const cardio = profile.maxAerobicMinutes ?? Infinity;
  const sets = profile.maxResistanceSets ?? Infinity;
  // Different card IDs can share one limit (e.g. squat variants).
  // Keep their cumulative sets distinct while collapsing equivalent paths.
  const capsByName=[member.health.value,member.restrictions.value,member.information.value,
    member.activity,member.experience,...rehabNoteFields(member).map(([,value])=>value)]
    .flatMap(restrictionClauses).flatMap(({source})=>{
      const cap=resistanceCeiling(source);
      return cap?.sets?[cap]:[];
    });
  let partial: Exercise[][] = [[]];
  for (const [index, group] of groups.entries()) {
    const future = new Set(groups.slice(index + 1).flat().map(exerciseIdentity));
    const best = new Map<string,{minutes:number; exercises:Exercise[]}>();
    const rejected = new Set<string>();
    for (const prefix of partial) for (const ex of group) {
      const exercises = [...prefix,ex];
      const slot = {...session, exercises};
      const aerobic = totals([slot]).aerobicMinutes;
      const counts = resistanceTotals(exercises);
      if (aerobic > cardio + 1e-9 || [...counts.values()].some(value => value > sets)) continue;
      const minutes = sessionMinutes(slot);
      if (minutes > member.minutes!) continue;
      // Later rows cannot undo a ban or reduce the accumulated dose.
      const issue=orderNoteIssue(member,slot,notes);
      if(issue){rejected.add(issue.detail);continue;}
      const byName=capsByName.map(cap=>exercises.reduce((sum,e)=>
        sum+(matchesCeiling(cap,e)?executionSets(e)??0:0),0));
      const key = JSON.stringify([aerobic,byName,[...future].map(id => counts.get(id) ?? 0)]);
      if (!best.has(key) || minutes < best.get(key)!.minutes) best.set(key, {minutes, exercises});
    }
    partial = [...best.values()].map(row => row.exercises);
    if (!partial.length) {
      if(rejected.size)throw new Error(session.date+' · 허용 지시와 제한을 함께 지키는 구성이 없습니다. '+[...rejected].join(' / '));
      const caps = [profile.maxAerobicMinutes == null ? "" : "유산소 합계 " + cardio + "분",
        profile.maxResistanceSets == null ? "" : "운동당 " + sets + "세트"].filter(Boolean).join(" · ");
      if(!caps)throw new Error("회당 가능 시간 안에 확인된 재활 운동의 실행량과 휴식을 담을 수 없습니다. 담당자와 허용 구성 또는 시간을 재확인하세요.");
      // Name only mandatory orders that would exceed a limit even without any choice group.
      const required = groups.flat().filter(ex => orderFor(member.rehab!,ex)?.role === "required");
      const excess: string[] = [];
      if (totals([{...session,exercises:required}]).aerobicMinutes > cardio + 1e-9) {
        for (const ex of required) if (ex.kind === "aerobic") excess.push(ex.name + " " + ex.minutes + "분");
      }
      for (const [id,count] of resistanceTotals(required)) {
        if (count > sets) excess.push(required.find(ex=>resistanceLimitKey(ex)===id)!.name + " " + count + "세트");
      }
      const conflict = excess.length ? "필수 지시 " + excess.join(", ") + ". " : "";
      throw new Error(session.date + " · " + conflict + "재활 지시의 실행량과 휴식을 유지하면서 확인한 상한(" + caps +
        ", 회당 " + member.minutes + "분)을 지키는 구성이 없습니다. 담당자와 지시 및 상한을 다시 확인하세요.");
    }
  }
  return partial[0];
}
class SessionBudgetError extends Error {
  constructor(message:string,readonly day:number,readonly movements:number){ super(message); }
}

export function generatePlan(member: Member, startDate: string, weeks = 4): Plan {
  const plan = emptyPlan(member, startDate, weeks); plan.origin = "generated";
  if (!Number.isInteger(member.daysPerWeek) || (member.daysPerWeek ?? 0) < 1 || (member.daysPerWeek ?? 8) > 7 || !Number.isFinite(member.minutes) || (member.minutes ?? 0) <= 0) {
    throw new Error("확인한 주당 횟수(1~7회)와 회당 시간을 입력하세요.");
  }
  if (member.age === null || member.age < 18) throw new Error("현재 자동 초안은 성인 범위입니다. 나이를 확인하거나 직접 계획을 구성하세요.");
  const problemChoice=choiceProblem(member);
  if(problemChoice)throw new Error(problemChoice);
  if(member.exerciseChoices?.length && !confirmedTraining(member))throw new Error('운동 조건의 출처와 기본 정보·환경을 다시 확인하세요.');
  const rehab = member.rehab !== null || member.goal === "rehab";
  if (!rehab && member.goal!=='rehab') plan.progression=weeklyCheck(member.goal);
  if (rehab) {
    const errors=member.rehab ? rehabIssues(member.rehab) : ['허용표 필요'];
    if(errors.length) throw new Error('프로토콜의 출처·현재 단계·기능·허용 운동과 실행량을 확인하세요. '+errors.join(' / '));
    if ((member.rehab!.sessionsPerWeek??0)>member.daysPerWeek!) throw new Error('지시한 주당 구성 횟수가 회원의 가능 횟수를 넘습니다.');
  }
  const problem = selectionProblem(member);
  if (problem) throw new Error(problem);
  const limitProblem = rehabLimitProblem(member);
  if (limitProblem) throw new Error(limitProblem);
  const unavailable = weekdayProblem(member);
  if (unavailable) throw new Error(unavailable);
  const requests = draftRequestIssues(member,startDate);
  if (requests.length) throw new Error(requests.map(issue => issue.detail).join(" "));
  if (!rehab && (member.trainingProfile?.leadResistanceId || (supportsMixedPriority(member) && member.trainingProfile?.mixedPriority)) && !confirmedTraining(member))
    throw new Error('우선순위를 적용하려면 기본 정보·환경의 출처와 확인일을 다시 확인하세요.');
  const profile = !rehab && confirmedTraining(member) ? member.trainingProfile : undefined;
  if (profile && trainingProfileIssues(profile).length) {
    throw new Error(`초안에 반영할 수행 정보를 확인하세요. ${trainingProfileIssues(profile).join(" · ")}`);
  }
  const resistanceDays=resistanceFrequency(member);
  const recent=confirmedRecentSessions(member);
  if (resistanceDays===0 && recent!==0 && member.preferredDaysPerWeek==null)
    throw new Error('최근 7일 근력운동이 0일입니다. 전체 활동과 구분해 이번 근력운동 시작 횟수를 희망 횟수에 직접 정하세요.');
  if (recent===0 && member.preferredDaysPerWeek==null)
    throw new Error('최근 7일간 운동이 0회입니다. 이번 계획의 시작 횟수를 희망 횟수에 직접 정하세요.');
  const requested = rehab ? member.rehab!.sessionsPerWeek ?? member.rehab!.maxSessionsPerWeek! :
    member.preferredDaysPerWeek ?? resistanceDays ?? recent ?? member.daysPerWeek!;
  const frequency = Math.min(requested, member.daysPerWeek!, member.availableWeekdays?.length ?? 7);
  const {patterns,tryOtherDates}=draftPatterns(member,startDate,weeks,frequency);
  const starts=selectedRecords(member);
  // Each rejected attempt must leave the rotation untouched. If agreed
  // movements do not fit together, move some to another day of this week.
  function fitPattern(offsets:number[],counts:Map<string,number>,week?:number) {
    const capacities=offsets.map(()=>3);
    while (true) {
      const trial=new Map(counts);
      try {
        const part=composePattern(member,{...plan,sessions:[]},offsets,profile,trial,week,capacities);
        return {part,trial};
      } catch (error) {
        if (!(error instanceof SessionBudgetError) || starts.length<2 || frequency===1 ||
            error.movements<=1 || error.movements>capacities[error.day]) throw error;
        capacities[error.day]=error.movements-1;
      }
    }
  }
  let firstError: Error | undefined;
  for (const offsets of patterns) {
    try {
      const {part}=fitPattern(offsets,new Map());
      checkStarts(member,part);
      return part;
    } catch (error) {
      if (!(error instanceof Error)) throw error;
      firstError ??= error;
    }
    if (!tryOtherDates) break;
  }
  // Loan windows or exclusions may require different weekdays. A failed attempt must not
  // consume movement rotations or leave partly built sessions in the plan.
  if (tryOtherDates && weeks>1 && patterns.length>1) {
    // Retry an earlier week if the next week would violate a response
    // constraint or leave an agreed start unused. Only revisit a boundary
    // when coverage or the movements on the preceding day have changed.
    const tried=new Set<string>();
    let failure:Error|undefined;
    function extend(prefix:Plan,counts:Map<string,number>,week:number):Plan|undefined {
      const previous=prefix.sessions.at(-1);
      const adjacent=previous?.date===addDays(startDate,week*7-1);
      const state=JSON.stringify([week,starts.map(r=>counts.has('start:'+r.cardId)),
        adjacent ? previous.exercises.filter(e=>e.kind==='resistance').map(e=>e.cardId) : []]);
      if (tried.has(state)) return;
      tried.add(state);
      for (const offsets of patterns) {
        try {
          const {part,trial}=fitPattern(offsets,counts,week);
          const next={...part,sessions:[...prefix.sessions,...part.sessions]};
          if (week===weeks-1) {
            checkStarts(member,next);
            return next;
          }
          const issue=responseIssues(member,next)[0];
          if (issue) throw new Error('수행 반응 확인 · '+issue.detail);
          const complete=extend(next,trial,week+1);
          if (complete) return complete;
        } catch (error) {
          if (!(error instanceof Error)) throw error;
          failure ??= error;
        }
      }
    }
    const candidate=extend(plan,new Map(),0);
    if (candidate) return candidate;
    if (failure) throw failure;
  }
  throw firstError ?? new Error("운동 가능 요일과 주당 횟수를 확인하세요.");
}

function checkStarts(member:Member, plan:Plan) {
  // Keep only movement and setup identity. Archiving the observation later
  // must not turn an unchanged multi-week draft into an agreed start.
  plan.draftReferences=priorRecords(member,plan.startDate).filter(r=>!r.start &&
    plan.sessions.some(s=>s.exercises.some(e=>matchesRecord(r,s,e))))
    .map(({cardId,equipmentKey})=>({cardId,equipmentKey}));
  const response=responseIssues(member,plan)[0];
  if (response) throw new Error('수행 반응 확인 · '+response.detail);
  for (const row of selectedRecords(member)) {
    if (!plan.sessions.some(s=>s.exercises.some(e=>matchesRecord(row,s,e)))) {
      throw new Error((CARDS.find(c=>c.id===row.cardId)?.name??'운동')+
        (plan.sessions.some(s=>forbidden(member,s.date,row.cardId))?' · 제외 기간 대조':'')+' · 시작량을 적용할 동작과 장비가 일치하는 회차가 없습니다. 동작 선택과 장소를 확인하거나 시작량 선택을 해제하세요.');
    }
  }
}

export function draftAerobicMinutes(owner:Member,frequency:number) {
  // Conservative draft defaults, not inferred tolerance or a clinical
  // threshold. Explicit starts and protocol orders take precedence.
  const recent=confirmedRecentSessions(owner);
  const addingDays=recent!=null && recent<frequency;
  return !addingDays ? 20 :
    recent===0 ? Math.min(10,Math.floor(20/frequency)) : Math.floor(20*recent/frequency);
}

function composePattern(member: Member, plan: Plan, offsets: number[], profile?: TrainingProfile,
                        occurrences=new Map<string,number>(), onlyWeek?:number, capacities?:number[]) {
  const {startDate, weeks} = plan;
  const rehab = member.rehab !== null;
  const strength = member.goal === "strength" || member.goal === "hypertrophy";
  const owner = member;
  const frequency = offsets.length;
  const limit = member.preferredMinutes ?? member.minutes!;
  const startAerobic = profile?.startAerobicMinutes;
  const {lead,cardioFirst}=draftPriority(owner);
  const aerobicDefault=draftAerobicMinutes(owner,frequency);
  const observations=priorRecords(owner,startDate);
  const {stableSchedule}=weekConditions(owner,frequency);
  const includeAerobic = !strength || startAerobic != null;
  const notes=aerobicNotes(member);
  const flexible=!rehab && startAerobic==null && profile && !profile.familiarOnly && !profile.resistanceRecords?.length;
  for (let week = onlyWeek ?? 0; week < (onlyWeek==null ? weeks : onlyWeek+1); week++) {
    const rotation=profile?.familiarOnly && responseRotation(owner,addDays(startDate,week*7),offsets);
    const swapLower=flexible && hingeFirst(owner,profile,addDays(startDate,week*7),offsets);
    for (let day = 0; day < frequency; day++) {
      const session: Session = { id: createEntryId(), date: addDays(startDate, week * 7 + offsets[day]), title: `${week + 1}주 · ${day + 1}회`, exercises: [] };
      if (owner.inventory) {
        const place = placeAt(owner.inventory, owner.inventory.weekly[day]);
        const problem = placeIssue(owner.inventory, place);
        if (problem) throw new Error(session.date + " · " + problem.message);
        session.placeId = place!.id;
      }
      const member = sessionEnvironment(owner, session);
      if (!rehab && includeAerobic && profile?.aerobicCardId === "cycle" && !equipmentAvailable(member, "자전거"))
        throw new Error(session.date + " · 확인한 유산소 운동에 자전거가 필요합니다. 사용 가능한 장비나 실제로 확인한 활동을 다시 확인하세요.");
      const observedHinge = profile?.familiarResistanceIds.includes("barbell-rdl") &&
        equipmentAvailable(member, "바벨") && !missingSettings("바벨", member.tools).length;
      const rehabGroups = rehab ? prepareRehabGroups(member, member.rehab!, session) : null;
      if (rehabGroups) {
        // Required orders stay separate. Only explicit choice groups can rotate.
        session.exercises = rehabGroups.map(options => options[day % options.length]);
        const limits = member.trainingProfile;
        const exceeds = (limits?.maxAerobicMinutes!=null && totals([session]).aerobicMinutes>limits.maxAerobicMinutes+1e-9) ||
          (limits?.maxResistanceSets!=null && [...resistanceTotals(session.exercises).values()].some(count=>count>limits.maxResistanceSets!));
        const choices=rehabGroups.some(options=>options.length>1);
        if (exceeds || sessionMinutes(session)>member.minutes! || (choices && orderNoteIssue(member,session,notes)))
          session.exercises = boundedOrders(session, rehabGroups, member,
            limits??{maxAerobicMinutes:null,maxResistanceSets:null}, notes);
        if (sessionMinutes(session) > member.minutes!) {
          throw new Error("회당 가능 시간 안에 확인된 재활 운동의 실행량과 휴식을 담을 수 없습니다. 담당자와 허용 구성 또는 시간을 재확인하세요.");
        }
        session.exercises = session.exercises.map(exercise => ({ ...structuredClone(exercise), id: createEntryId() }));
      } else {
        const squat = member.equipment.includes("덤벨") ? "goblet-squat" : member.equipment.includes("의자") ? "chair-squat" : "squat";
        const pull = member.equipment.includes("밴드") && !missingSettings("밴드", member.tools).length ? "band-row" : member.equipment.includes("덤벨") ? "dumbbell-row" : "bird-dog";
        const hinge=swapLower ? day===0 : day%2===1 || (frequency===1 && observedHinge && week%2===1);
        const main: [Card, string][] = [
          hinge ? [machineCards.hipThrust, "bridge"] : [machineCards.legPress, squat],
          [machineCards.chestPress, "wall-push"],
          [machineCards.seatedRow, pull],
        ];
        const warm = makeExercise("warm-up"); warm.minutes = 3;
        const cool = makeExercise("cool-down"); cool.minutes = 2;
        const selection = resistanceSelection(owner,session);
        if (selection?.problem) throw new Error(selection.problem);
        const starts=selectedRecords(owner);
        const rules=activeChoices(owner,session.date);
        const pref=(card:Card)=>preference(owner,session.date,card.id);
        const blocked=(card:Card)=>forbidden(owner,session.date,card.id);
        const priority=(card:Card)=>{
          const row=starts.find(r=>r.cardId===card.id);
          if (!row) return 0;
          const assigned=assignStock(owner,session,makeExercise(card.id,member.tools));
          // A prior use at a different location did not consume the agreed start.
          if (!matchesRecord(row,session,assigned)) return -1;
          if (occurrences.has('start:'+card.id)) return 1;
          // Do not crowd the first day with starts that fit on a later day.
          // A different location or an expired loan may remove that option.
          const later=offsets.some((offset,i)=>{
            if (i<=day) return false;
            if(forbidden(owner,addDays(startDate,week*7+offset),card.id))return false;
            if (!owner.inventory) return true;
            const slot={...session,date:addDays(startDate,week*7+offset),placeId:owner.inventory.weekly[i]};
            const env=sessionEnvironment(owner,slot);
            return usableResistance(env,card) &&
              matchesRecord(row,slot,assignStock(owner,slot,makeExercise(card.id,env.tools)));
          });
          return later ? 2 : 3;
        };
        const index=week*7+offsets[day];
        // Use a repeating boundary for a multi-week schedule so the last
        // week doesn't gain extra sets just because the plan ends there.
        const next=offsets[day+1] ?? (weeks>1 ? offsets[0]+7 : Infinity);
        const previous=offsets[day-1] ?? (weeks>1 ? offsets[frequency-1]-7 : -Infinity);
        const adjacent=next-offsets[day]===1 || offsets[day]-previous===1;
        // Split an odd number of purposes consistently even if a run
        // begins in the preceding week. Seven consecutive days have no gap.
        let preceding=0;
        while (preceding<(weeks>1 ? 6 : offsets[day]) &&
          offsets.includes((offsets[day]-preceding+6)%7)) preceding++;
        // After day one, the actual previous selection determines the
        // complement. Its size may differ after a time or equipment limit.
        const smallerHalf=frequency===7 ? day%2===0 : day===0 && week===0 && preceding%2===1;
        const familiar=profile?.familiarResistanceIds ?? [];
        const available=CARDS.filter(c=>familiar.includes(c.id) && c.kind==='resistance' &&
          !everyday(c.id) && usableResistance(member,c) && !blocked(c));
        const defaults=main.map(([machine,id])=>equipmentAvailable(member,machine.equipment)
          ? machine : CARDS.find(c=>c.id===id)!);
        // If another day already covers a lower-body pattern, keep its slot.
        // With a single day, both patterns and explicit starts must be considered.
        const options=selection?.available.filter(c=>!rotation || rotation(day,c.id,plan.sessions)) ?? [
          ...defaults.flatMap(base=>{
            const known=available.filter(c=>c.purpose===base.purpose);
            const usable=(c:Card)=>usableResistance(member,c) && !blocked(c);
            const ordinary=known.length ? known : usable(base) ? [base] : [];
            const displaced=CARDS.some(c=>c.purpose===base.purpose && familiar.includes(c.id) && !usable(c));
            const reconsider=displaced || blocked(base) || pref(base)<0 || known.some(c=>pref(c)<0) ||
              rules.some(r=>r.kind==='prefer' && CARDS.some(c=>c.id===r.cardId && c.purpose===base.purpose));
            if(!reconsider)return ordinary;
            // Only offer simple substitutions. Specialist equipment still requires demonstration.
            const substitutes=CARDS.filter(c=>c.kind==='resistance' && c.purpose===base.purpose &&
              !everyday(c.id) && usable(c) && !known.includes(c) &&
              (c===base || c.id.startsWith('machine-') || ['squat','chair-squat','bridge','wall-push','push-up','dumbbell-row','band-row','bird-dog','dead-bug'].includes(c.id)));
            const choices=[...known,...substitutes].filter(c=>!restrictionIssue(member,c));
            const acceptable=choices.filter(c=>pref(c)>=0 || priority(c)>0);
            const pool=acceptable.length ? acceptable : choices;
            const first=pool.filter(c=>known.includes(c)||pref(c)>0);
            if(first.length)return first;
            if(pool.includes(base))return [base];
            return pool.slice(0,1);
          }),
          ...available.filter(c=>!defaults.some(base=>base.purpose===c.purpose) &&
            (frequency===1 || adjacent || starts.some(r=>r.cardId===c.id) ||
              ![machineCards.legPress.purpose,machineCards.hipThrust.purpose].includes(c.purpose))),
        ];
        // A calendar week can start in the middle of a run. When the
        // default lower-body slot repeats yesterday, recover its counterpart
        // from this plan only if it still fits alongside the remaining lift.
        if (strength && adjacent && !selection && !includeAerobic && !starts.length && frequency>1 &&
            !(day===0 && preceding%2===1) && occurrences.get('last:'+defaults[0].purpose)===index-1 &&
            new Set(options.map(c=>c.purpose)).size===3 && options.some(c=>c.purpose===defaults[0].purpose)) {
          const fresh=options.filter(c=>occurrences.get('last:'+c.purpose)!==index-1);
          const spare=day%2 ? [machineCards.legPress, CARDS.find(c=>c.id===squat)!]
            : [machineCards.hipThrust,CARDS.find(c=>c.id==='bridge')!];
          const other=spare.find(c=>occurrences.has(c.id) && occurrences.get('last:'+c.purpose)!==index-1 &&
            !options.some(o=>o.purpose===c.purpose) && usableResistance(member,c) && !blocked(c) &&
            pref(c)>=0 && !restrictionIssue(member,c));
          if (other && new Set(fresh.map(c=>c.purpose)).size===1) {
            const preview=(c:Card)=>{
              const ex=assignStock(owner,session,makeExercise(c.id,member.tools));
              const {dose}=draftResistanceDose(owner,session,ex,startDate,frequency,false);
              return {...ex,...dose};
            };
            const extra=preview(other);
            if (fresh.every(c=>sessionMinutes({...session,exercises:[warm,preview(c),extra,cool]})<=limit))
              options.push(other);
          }
        }
        // On a reduced day give the longer agreed movement the single
        // slot, leaving shorter ones able to share another session.
        if (capacities?.[day]===1) {
          const time=(card:Card)=>{
            const row=starts.find(r=>r.cardId===card.id);
            return row?.start && priority(card)>0 ?
              exerciseMinutes({...makeExercise(card.id,member.tools),...row.start}) : 0;
          };
          options.sort((a,b)=>time(b)-time(a));
        }
        const yesterday=new Set(options.filter(c=>occurrences.get('last:'+c.purpose)===index-1).map(c=>c.purpose));
        // Alternating lower-body slots add a purpose across a week boundary
        // when only one of the two is visible on the first day.
        const alternate=day%2 ? machineCards.legPress.purpose : machineCards.hipThrust.purpose;
        const extraPurpose=!selection && frequency%2===0 && !options.some(c=>c.purpose===alternate);
        const recorded=(card:Card)=>{
          const row=observations.find(r=>r.cardId===card.id && !r.start && !hasResponse(r));
          if (!row) return false;
          const candidate=assignStock(owner,session,makeExercise(card.id,member.tools));
          return matchesRecord(row,session,candidate) && !restrictionIssue(member,candidate);
        };
        if(!options.length && rules.length)throw new Error(session.date+' · 제외 조건과 현재 장비에서 사용할 운동이 없습니다. 운동 목록과 장소를 확인하세요.');
        // A single session cannot cover four purposes. Keep the familiar
        // first week, then let usage counts rotate the existing candidates.
        const rotate=flexible && frequency===1 && new Set(options.map(c=>c.purpose)).size>3 &&
          options.some(c=>!familiar.includes(c.id)) && options.every(c=>!restrictionIssue(owner,c));
        const picked=chooseResistance(options,occurrences,member.goal,priority,recorded,pref,rotate && week>0 ? [] : familiar,index,adjacent,
          smallerHalf && !extraPurpose,capacities?.[day]??3,
          !selection && frequency>1 ? defaults[0].purpose : undefined);
        // Rotation chooses the movements, not which lift keeps its sets
        // first when the time budget is tight.
        if(rotate)picked.sort((a,b)=>options.indexOf(a)-options.indexOf(b));
        // Reorder only already eligible movements. Never add a lift, displace
        // an agreement, or move an exercise across a recovery boundary.
        const first=lead ? picked.findIndex(c=>c.id===lead.id) : -1;
        if (first>0) picked.unshift(...picked.splice(first,1));
        const resistance = picked.map(({id}) => {
          const ex=assignStock(owner,session,makeExercise(id,member.tools));
          const {guidance,dose}=draftResistanceDose(owner,session,ex,startDate,frequency,yesterday.has(ex.purpose));
          Object.assign(ex,guidance,dose);
          return ex;
        }).filter(ex => !member.inventory || ex.cardId !== "wall-push" || !!ex.allocation?.support);
        const locked=new Set<Exercise>();
        for (const row of starts) {
          const ex=resistance.find(e=>matchesRecord(row,session,e));
          if (ex) {
            Object.assign(ex,row.start);
            applyResponseGuidance(ex,row);
            ex.startBinding={cardId:row.cardId,equipmentKey:row.equipmentKey};
            occurrences.set('start:'+row.cardId,1);
            locked.add(ex);
          }
        }
        session.exercises = [warm, ...resistance, cool];
        const preferAerobic = cardioFirst;
        if (includeAerobic) {
          const source=profile?.aerobicCardId ?? (member.equipment.includes("자전거") && day % 2 ? "cycle" : "walk");
          const other=source==='cycle'?'walk':'cycle';
          const switchable=startAerobic==null && !forbidden(owner,session.date,other) &&
            (other==='walk'||equipmentAvailable(member,'자전거')) && !restrictionIssue(member,makeExercise(other));
          const replace=forbidden(owner,session.date,source) ||
            preference(owner,session.date,other)>preference(owner,session.date,source);
          const aerobic = makeExercise(switchable && replace ? other : source);
          // An upper bound never raises the default. Only an explicit agreement can do so.
          const budget = preferAerobic ? 20 : Math.max(1, Math.floor(limit - sessionMinutes(session) - 0.5));
          aerobic.minutes = startAerobic ?? Math.min(profile?.maxAerobicMinutes ?? 20, aerobicDefault, budget);
          session.exercises.splice(preferAerobic ? 1 : session.exercises.length - 1, 0, assignStock(owner, session, aerobic));
        }
        // Retain each movement, its rest and any agreed aerobic duration.
        while (sessionMinutes(session) > limit) {
          const aerobic = startAerobic == null && session.exercises.find(ex => ex.kind === "aerobic" && (ex.minutes ?? 0) > 1);
          const adjustable=resistance.filter(ex=>!locked.has(ex) && (ex.sets??0)>1);
          // Protect the first lift. Where possible, cut a repeated purpose
          // before cutting the only exposure to a movement this week.
          const previousSets=(ex:Exercise)=>occurrences.get('week:'+week+':'+ex.purpose)??0;
          const others=lead ? adjustable.filter(ex=>ex.cardId!==lead.id) : adjustable;
          const candidates=others.length ? others : adjustable;
          const cut=strength && stableSchedule
            ? candidates.reverse().sort((a,b)=>previousSets(b)-previousSets(a))[0]
            : candidates[0];
          if (cut && (preferAerobic || !aerobic)) cut.sets!--;
          else if (aerobic) aerobic.minutes = Math.max(1, aerobic.minutes! - 1);
          else break;
        }
        if (sessionMinutes(session) > limit) {
          if (locked.size) throw new SessionBudgetError(session.date+' · '+[...locked].map(ex=>ex.name+' '+doseText(ex)).join(', ')+
            (startAerobic!=null?' · 유산소 '+startAerobic+'분':'')+' · 준비·정리와 전환 포함 약 '+Number(sessionMinutes(session).toFixed(2))+
            '분으로 '+limit+'분을 넘습니다. 합의한 시작량이나 회당 시간을 확인하세요.',day,resistance.length);
          if (startAerobic != null) throw new Error(session.date + " · 합의한 유산소 " + startAerobic +
            "분과 준비·저항운동·휴식·정리를 " + limit + "분 안에 담을 수 없습니다. 시작 분량과 일정 또는 운동 구성을 다시 확인하세요.");
          throw new Error("현재 시간 안에 준비·본운동·정리를 담는 후보가 없습니다. 시간을 늘리거나 직접 세션을 구성하세요.");
        }
      }
      const conflict=aerobicNoteIssue(notes,session);
      if (conflict) throw new Error(conflict.detail);
      for(const ex of session.exercises) {
        const excluded=choiceIssue(owner,session.date,ex);
        if(excluded)throw new Error(session.date+' · '+excluded+' · 합의한 분량과 허용 가능한 대체 동작을 확인하세요.');
        const issue=exerciseRestriction(member,ex,session.exercises);
        if(issue) throw new Error(session.date+' · '+issue.detail);
      }
      for (const ex of session.exercises.filter(e=>e.kind==='resistance')) {
        const key='week:'+week+':'+ex.purpose;
        occurrences.set(key,(occurrences.get(key)??0)+(ex.sets??0));
      }
      plan.sessions.push(session);
    }
  }
  if (rehab) plan.progression = member.rehab!.progression;
  return plan;
}
