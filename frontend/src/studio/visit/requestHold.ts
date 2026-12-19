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

export function requestHold(text:string):RequestHold|undefined {
  const {parts,asks}=classify(text);
  if(!asks.length) return 'unclear';
  const tail=parts.slice(parts.indexOf(asks[0])).join('');
  if(withdrawn.test(tail) || reported.test(tail)) return 'unclear';
  if(asks.length>1 || joined.test(asks[0])) return 'multiple';
}

export const holdMessage={
  multiple:'여러 질문이 있을 수 있어 하나만 고르지 않았습니다. 원문과 대조해 함께 적거나 먼저 다룰 질문을 확인하세요.',
  unclear:'현재 질문을 확인하기 어렵습니다. 방문자에게 확인한 질문만 직접 적으세요. 질문이 없으면 취소할 수 있습니다.',
};
