import { signals } from '../visit/interview/extract';
import { thirdParty } from '../visit/transcriptSignals';
import { scheduleBarrier, scheduleFirst } from '../visit/interview/policy';

export const conditional = ['barrier','availability','support'] as const;
export type Concern = typeof conditional[number];

export function isConcern(field: string): field is Concern {
  return conditional.some(item=>item===field);
}

// A recurring difficulty is different from asking to end this conversation.
// Only remove an explicit account of a habit when checking for a separate stop.
const recurringStop = /(?:매번|자꾸|번번이|늘|항상|계속)(?:운동(?:을|은)?|하다가|하다)?그만(?:둬요|둡니다|두게돼요|두곤해요|두는데|뒀어요|뒀습니다)/g;
const repeated = /작심삼일|(?:매번|자꾸|늘|항상|번번이).{0,10}(?:포기|관둬|관두|흐지부지)|(?:꾸준히|지속|이어가|계속하).{0,8}(?:어려|어렵|포기|안돼|안되|못하|못해)/;
const unfamiliar = /막막|낯설|익숙하지|(?:어떻게|무엇|무슨|어떤|뭘|어디서|뭐부터|어디부터|방법|사용법).{0,14}(?:모르|몰라|헷갈|감이안)/;
const supportDetail = /^(?:기구사용법|운동선택|자세익히기|운동자세|자세|동작|운동순서)(?:이|가|을|를|부터)?(?:요|이요|이에요|예요|입니다|알고싶어요|배우고싶어요|어려워요)?[.!]*$/;

export function endsConversation(compact:string) {
  return /(?:상담|대화|질문)(?:을|를|은|는)?(?:이제|오늘은)?(?:(?:끝내|마치|마무리하|종료하)(?:고싶어요|고싶습니다|겠습니다|자|세요)|(?:끝내|마쳐|마무리해|종료해)(?:줘요?|주세요|요)|(?:끝낼|마칠|종료할)(?:게요?|래요?)|종료)[.!。]*$/.test(compact);
}

export function describesRepeatedStop(compact:string) {
  const rest=compact.replace(recurringStop,'');
  return rest!==compact && !endsConversation(rest) && !/그만|마칠|여기까지|설명만|결과만|상담종료|안할|안하|싫|하지않|원하지|말고/.test(rest);
}

export function concerns(text:string):Concern[] {
  const q=text.replace(/\s/g,'');
  const result:Concern[]=[];
  if(!q || thirdParty.test(q) || signals(text).privateNote ||
    /아니|아닌|않|말고|취소|정정|철회|막막하지|낯설지|(?:야근|근무|부담|어려움)(?:은|는|이|가)?없|안막막|안어려|안낯설/.test(q))return result;
  if(scheduleFirst(text) || scheduleBarrier(text))result.push('availability');
  if(unfamiliar.test(q))result.push('support');
  // If the person already named a difficulty, ask about that directly.
  if(!result.length && (repeated.test(q) || describesRepeatedStop(q)))result.push('barrier');
  return result;
}

const scheduleReason = /^(?:잦은)?(?:야근|교대근무|시간부족)(?:때문|때문이|이잦|이많|때문에시간이부족)?(?:요|예요|이에요|입니다|아요|아서요|해요|했어요)?$/;
const helpReason = /^(?:기구|운동|헬스장|헬스기구|동작|자세).{0,16}(?:막막해요|막막했어요|낯설어요|모르겠어요|몰라요|몰랐어요)$/;
const otherReason = /^(?:(?:시간이|동기가)부족(?:해요|했어요)|(?:혼자하니)?재미가없(?:어요|었어요))$/;

// Keep explicit answers intact for confirmation. Do not extract a reason
// from a report of stopping alone, a question, or competing explanations.
export function concernAnswer(text:string, asked?:string):'barrier'|'support'|undefined {
  const q=text.replace(/\s/g,'').replace(/[.!]+$/,'');
  if(thirdParty.test(q) || /[?？.,!]|궁금|아니|말고|취소|정정|바꿔|대신|확실하지|아마|같아요|거나|혹은|또는/.test(q))return;
  if(asked==='support' && supportDetail.test(q))return 'support';
  if(asked==='barrier' && (scheduleReason.test(q) || otherReason.test(q) ||
    (helpReason.test(q) && !/않|없|[0-9]|안해|안하/.test(q))))return 'barrier';
}
