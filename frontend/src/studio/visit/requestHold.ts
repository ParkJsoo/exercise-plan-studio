import {privateAttribution, privateInterview} from './interviewPrivacy';
import rules from '../../../../data/consultation-requests.json' with {type:'json'};

const boundary=new RegExp(rules.boundary);
const request=new RegExp(rules.request.join('|'));
const recalled=new RegExp(rules.recalled);
const reported=new RegExp(rules.reported.join('|'));
const withdrawn=new RegExp(rules.withdrawn.join('|'));
const joined=new RegExp(rules.joined.join('|'));

export type RequestHold='multiple'|'unclear';

// Match the server veto on the original note, before accepting any generated
// fields. Normalized text is never used as a source quote.
function classify(text:string) {
  const parts=text.normalize('NFKC').split(boundary).map(part=>part.replace(/\s/g,''));
  const asks=parts.filter(part=>request.test(part) && !recalled.test(part));
  return {parts,asks};
}

export function hasRequestCue(text:string){
  return classify(text).asks.length>0;
}

function hold(text:string):RequestHold|undefined {
  const {parts,asks}=classify(text);
  const [first] = asks;
  if(first === undefined) return 'unclear';
  const tail=parts.slice(parts.indexOf(first)).join('');
  if(withdrawn.test(tail) || reported.test(tail)) return 'unclear';
  if(asks.length>1 || joined.test(first)) return 'multiple';
}

export const introduction=new RegExp(rules.introduction);
const previous=new RegExp(rules.previous.join('|'));
const current=new RegExp(rules.current);
const currentEnding=new RegExp(rules.currentEnding);
const excludeHistory=new RegExp(rules.excludeHistory);
const excludeCurrent=new RegExp(rules.excludeCurrent);

// Keep the original spelling and punctuation. Never interpret a fragment
// of the final sentence, even when a second request looks less important.
export function separateQuestion(text:string){
  const note=text.trim();
  const end=note.indexOf('.');
  if(note.length>280 || end<0 || !note.includes('?')) return;
  const question=note.slice(end+1).trim();
  const normalized=note.replace(/\s/g,'');
  if(!current.test(question) || introduction.test(note) || privateInterview(note) || privateAttribution.test(normalized) ||
      excludeHistory.test(normalized)) return;
  const history=previous.exec(note.slice(0,end+1).replace(/\s/g,''));
  if(!history || (history[1] && request.test(history[1]))) return;
  const compact=question.replace(/\s/g,'');
  if(currentEnding.test(compact) && !excludeCurrent.test(compact.slice(0,-1)) && !hold(question)) return question;
}

export function requestHold(text:string):RequestHold|undefined {
  return separateQuestion(text) ? undefined : hold(text);
}

export const holdMessage={
  multiple:'여러 질문이 있을 수 있어 하나만 고르지 않았습니다. 원문과 대조해 함께 적거나 먼저 다룰 질문을 확인하세요.',
  unclear:'현재 질문을 확인하기 어렵습니다. 방문자에게 확인한 질문만 직접 적으세요. 질문이 없으면 취소할 수 있습니다.',
};
