import { QUESTION_LIMIT } from '../chat/question';
import rules from '../../../../data/consultation-history.json' with {type:'json'};
import { signals } from '../visit/interview/extract';
import { thirdParty } from '../visit/transcriptSignals';

type HistoryField = 'activity' | 'experience';
type Evidence = Partial<Record<HistoryField,string>>;

const otherPerson=new RegExp(rules.otherPerson);
export const nonActivity=new RegExp(rules.nonActivity);
export const pastAction=new RegExp(rules.past);
const past=new RegExp(rules.sport+rules.past);
const current=new RegExp(rules.sport+rules.current);
const disputed=new RegExp(rules.disputed);
export const interrupted=new RegExp(rules.interrupted);
const pastTime=new RegExp(rules.pastTime);

export function aboutSomeoneElse(text:string) {
  const compact=text.replace(/\s/g,'');
  return thirdParty.test(compact) || otherPerson.test(compact);
}

// Reconstruct the only complete source sentences the browser could accept.
// A server proposal cannot remove a negation or select one of competing answers.
export function historyEvidence(text:string):Evidence {
  const q=text.replace(/\s/g,'');
  const flags=signals(text);
  if(flags.privateNote || flags.hold || flags.caution || flags.safety ||
    aboutSomeoneElse(q) || disputed.test(q) || interrupted.test(q) || text.length>QUESTION_LIMIT)return {};
  const sentences=text.split(/[.!。]/).map(s=>s.trim()).filter(Boolean);
  if(sentences.length>6)return {};
  const eligible:Evidence={};
  const seen=new Set<HistoryField>();
  for(const sentence of sentences){
    const source=sentence.replace(/\s/g,'');
    if(nonActivity.test(source) || sentence.length>140)continue;
    const field=past.test(source) ? 'experience' : current.test(source) &&
      !pastTime.test(source) ? 'activity' : undefined;
    if(!field)continue;
    if(seen.has(field) || text.indexOf(sentence)!==text.lastIndexOf(sentence))delete eligible[field];
    else eligible[field]=sentence;
    seen.add(field);
  }
  return eligible;
}
