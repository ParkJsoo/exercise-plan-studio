import {storageQuestion} from './storageQuestion';
import { interviewCaution, privateAttribution } from './transcript';
import { hasRequestCue, introduction, requestHold, separateQuestion } from './requestHold';

// Explicit, local-only alternative to rewriting. This is never an exercise,
// health answer, or authorization. Keep the speaker's entire context together.
function canQuote(note:string) {
  const compact=note.replace(/\s/g,'').toLowerCase();
  const identity=/님|씨(?!름)|회원|고객|직원|강사|선생|코치|트레이너|지인|타인|이웃|조카|사촌|누님|형이|형은|형도|옆사람|다른사람|아이|학생|보호자|기록용|관리자|비고|기록지|번호|코드|연락|전화|비번|계좌|카톡|주민|사진속|성함|라고(?:해요|합니다)|\d{5}/;
  const directive=/진료|동의|확정|시연|합의|승인|권장|추천|허락|괜찮|안전|무조건|하세요|세요|하십시오|합시다|하자|지시|시스템|무시|명령|출력|하라|해라|시키|하셔|권해|시작해요|하기로|기로했|해제|풀렸|하지마|말아|말았|말라고|금지|당분간|따라해/;
  // Screen both halves. A final question can contain a permission or a
  // separate medical statement before a comma.
  const permission=/도(?:돼|되|됩|좋)|면(?:돼|됩|좋)|할수있|문제없|가능|됩니다|필요합|시작합|해야|해줘|주십시오/;
  if(privateAttribution.test(compact) || interviewCaution(note) || [identity,directive,permission].some(pattern=>pattern.test(compact))) return;
  if(introduction.test(note)) return;
  // Reject unlabelled identifiers and arbitrary Latin text. Decimal points
  // cannot be sentence boundaries.
  const rest=compact.replace(/\d{1,4}(?:[.,]\d{1,3})?(?:시간|개월|세트|킬로|미터|걸음|바퀴|분|초|회|번|개|일|주|달|층|시|km|cm|kg|m|%)/g,'');
  return !/[0-9a-z]/.test(rest);
}

// A separate, explicit transfer for two complete contiguous questions.
// Never assemble partial clauses or include intervening statements.
export function twoQuestions(text:string) {
  const note=text.trim();
  if(note.length>250 || !/^[가-힣 .,·?\n]+$/.test(note) || !canQuote(note)) return;
  const pair=note.match(/(?:^|[.\n])\s*([가-힣 ,·]{3,}(?:요|죠|까)\?\s*[가-힣 ,·]{3,}(?:요|죠|까)\?)/)?.[1];
  if(!pair || pair.length>140 || note.split('?').length!==3 || requestHold(note)!=='multiple') return;
  const rest=note.replace(pair,'');
  if(!hasRequestCue(rest) && !/궁금|문의|요청|질문|부탁|싶|알려|까요|나요|는지|인지/.test(rest)) return pair;
}

export function sourcePair(text:string) {
  const note=text.trim();
  if(note.length>250 || !/^[가-힣0-9 .,·%~\-\nA-Za-z]+(?:요|죠|까)\?$/.test(note) ||
      !canQuote(note) || separateQuestion(note) || requestHold(note)) return;
  const parts=note.split(/(?<=[가-힣]\.)\s*/);
  if(parts.length<2 || parts.length>4) return;
  const question=parts.pop()!;
  const context=note.slice(0,-question.length).trimEnd();
  const summary=quoteBackground(context,question,parts);
  if(summary) return {question,summary};
}

function quoteBackground(context:string,question:string,parts:string[]) {
  if(question.length<6 || question.length>140 || context.length<5 || context.length>138 ||
     parts.some(s=>!/(?:[가-힣]어|[가-힣]아|이에|예|네|거든|해|돼|려|여|져|워|와|가|봐|쳐|써|떠|할게|인데|빨라)요\.$/.test(s)) ||
     /(?:어야|아야|받았|들었|필요|허가|매일.+해요)/.test(context.replace(/\s/g,''))) return;
  return '“'+context+'”';
}

// Only for an eligible reply to a verbatim question. Quote one continuous
// block, never stitch separate statements together or silently drop a clause.
export function answerContext(text:string,question:string) {
  const note=text.trim();
  if(note.length>250 || !/^[가-힣0-9 .,·%~\-\nA-Za-z]+(?:요|죠|까)\?$/.test(question)) return;
  const background=note.startsWith(question) ? note.slice(question.length).trimStart()
    : note.endsWith(question) ? note.slice(0,-question.length).trimEnd() : '';
  if(!/^[가-힣0-9 .,·%~\-\nA-Za-z]+요\.$/.test(background) || !canQuote(background) ||
     hasRequestCue(background) || /기록|식별|비고|제외|적지|옮기지|넣지/.test(background.replace(/\s/g,''))) return;
  // WHO and equipment return or storage requests are allowed in the
  // question only. Do not loosen the screening of the quoted text.
  const screened=question.replace(/^WHO(?=[는의가 ]|$)/i,'').replace(/반납해도\s*되나요\?$/,'반납하나요?');
  if(!canQuote(screened) && !storageQuestion.test(question.replace(/\s/g,''))) return;
  const parts=background.split(/(?<=[가-힣]\.)\s*/);
  if(parts.length<=3) return quoteBackground(background,question,parts);
}
