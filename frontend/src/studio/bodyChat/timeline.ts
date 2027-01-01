import { QUESTION_LIMIT } from '../chat/question';
import rules from '../../../../data/consultation-history.json' with {type:'json'};
import { aboutSomeoneElse } from './history';
import { setting } from '../bodyAdvice';
import { minutesValue, signals } from '../visit/interview/extract';

type Schedule = { place?:string; minutes?:string; availability?:string };
type Contrast = Schedule & { experience:string; activity?:string; barrier?:string };
type Timeline = {kind:'clear'; answers:Contrast} | {kind:'unclear'};

const earlier='(?:예전(?:에는|에|엔)?|전에는|전엔|한때는?|과거(?:에는|에|엔)?|작년(?:에는|에|엔)?|한동안)';
const now='(?:지금은?|요즘(?:에는|엔|은)?|현재는?|이제는?)';
const frequency='(?:매일|가끔|종종|주말(?:마다|에)?|평일(?:마다|에)?|아침마다|저녁마다|퇴근후)?';
const pastVerb='(?:했었|했|다녔|배웠|해봤|쳤|탔)';
const pastLead=new RegExp('^'+earlier+'?'+frequency+rules.sport+pastVerb+'(?:는데|고|지만)$');
const pastEnd=new RegExp('^'+earlier+frequency+rules.sport+rules.past);
const currentLead=new RegExp('^'+now+frequency+rules.sport+'(?:하고|치고|타고|다니고)$');
const currentEnd=new RegExp('^'+now+frequency+rules.sport+rules.current);
const boundary=new RegExp('(?<=는데|지만|고)\\s*,?\\s*(?='+now+'|'+earlier+')');
const sport=new RegExp(rules.sport);
const currentMarker=new RegExp('^'+now);
const pause=/^(?:운동[을은]?)?(?:거의)?(?:못해요|못합니다|못하고있어요|못하고있습니다|안해요|안합니다|하지않아요|쉬고있어요|쉬는중이에요|쉬어요)$/;
const compact=(s:string)=>s.replace(/\s/g,'');
export function pausedAfterExperience(experience:string, activity:string) {
  const q=compact(activity);
  return pastLead.test(compact(experience)) && currentMarker.test(q) && pause.test(q.replace(currentMarker,''));
}

// A negative answer is safe to separate only when it describes the entire
// current clause. Keep the limiting words ("거의 못") in the proposed answer.
function currentState(source:string):Pick<Contrast,'activity'|'barrier'>|undefined {
  if(currentEnd.test(compact(source)))return {activity:source};
  if(!currentMarker.test(source))return;
  const suffix=source.replace(currentMarker,'').trim();
  if(/^(?:시간이부족(?:해요|합니다)|야근이(?:많|잦)(?:아요|습니다))$/.test(compact(suffix)))
    return {barrier:suffix};
  const reason=suffix.match(/^(?:야근|교대\s*근무)(?:\s*때문에|\s*으로|\s*로|[이가]\s*(?:잦아서|많아서))/)?.[0];
  const activity=reason ? suffix.slice(reason.length).trim() : suffix;
  if(!pause.test(compact(activity)))return;
  return reason ? {activity,barrier:reason} : {activity:source};
}

// Keep an independent time of day when the same sentence also gives minutes.
function separateSchedule(line:string):Schedule|undefined {
  const prefix=line.match(/^(아침|저녁|오전|오후|주말(?:\s*오전)?|점심\s*식후|퇴근\s*후)(?:에)?\s*/);
  const extra:Schedule={};
  if(prefix?.[1])extra.availability=prefix[1];
  const rest=line.slice(prefix?.[0].length ?? 0);
  if(prefix && /^(?:가능해요|가능합니다|이요|요|이에요)?$/.test(rest))return extra;
  const location=rest.match(/^(공원|거실|체육관|실내|사무실|산책로)에서\s*(?=\d)/);
  const pair=setting(rest.slice(location?.[0].length ?? 0));
  if(!pair || !minutesValue(pair.time))return;
  extra.minutes=pair.time;
  const place=location?.[1] ?? pair.place;
  if(place)extra.place=place;
  return extra;
}

// Only split on explicit time transitions, never on a bare conjunction.
// Unsupported contrasts must not fall through to single-fact extraction.
export function exerciseTimeline(text:string):Timeline|undefined {
  const sentences=text.split(/[.!。]/).map(s=>s.trim()).filter(Boolean);
  // Two complete answers in distinct time periods can be reviewed together.
  // Keep the entire statement (including any stop) on its original side.
  if(sentences.length===2 && !signals(text).privateNote && !aboutSomeoneElse(text) &&
    !/[?？]|아니|정정|못|없|않|말고|거나|또는|안\s*(?:해|하|가|타)|주민|전화|취소/.test(text)){
    const activity=sentences.find(s=>currentMarker.test(compact(s)) &&
      /(?:걸어요|걷습니다|타요|뛰어요|다녀요|쳐요|합니다|해요)$/.test(compact(s)) &&
      /걸어요|걷습니다|산책|자전거|운동|수영|러닝/.test(s));
    const experience=sentences.find(s=>new RegExp('^'+earlier).test(compact(s)) &&
      sport.test(s) && /(?:했|탔|쳐봤|배웠|다녔|뒀|두었)(?:고요|어요|습니다)$/.test(compact(s)));
    if(activity && experience)return {kind:'clear',answers:{activity,experience}};
  }
  const mixed=sentences.find(s=>boundary.test(s) && sport.test(compact(s)));
  if(!mixed)return;
  const unclear={kind:'unclear'} as const;
  if(sentences.length>2 || text.length>QUESTION_LIMIT || signals(text).privateNote || aboutSomeoneElse(text))return unclear;
  const parts=mixed.split(boundary);
  const [left,right]=parts;
  if(parts.length!==2 || !left || !right)return unclear;

  // A separate, explicit setting is independent of the two time periods.
  const other=sentences.find(s=>s!==mixed);
  const extra=sentences.length===1 ? {} : other && separateSchedule(other);
  if(!extra)return unclear;
  if(pastLead.test(compact(left))){
    const current=currentState(right);
    if(current)return {kind:'clear',answers:{experience:left,...current,...extra}};
  }
  if(currentLead.test(compact(left)) && pastEnd.test(compact(right)))
    return {kind:'clear',answers:{activity:left,experience:right,...extra}};
  return unclear;
}
