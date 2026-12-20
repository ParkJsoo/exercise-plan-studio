import {storageQuestion} from './storageQuestion';
import {needsIndividualReview} from './restrictions';
import type {Review} from '../../../../tools/retrieval.mjs';
import {edition} from '../plan/references';
import {editionState} from '../plan/evidence';
import {introduction, requestHold, separateQuestion} from './requestHold';
import {interviewCaution, privateAttribution} from './transcript';
import type {VisitDraft} from './types';

export type Answer = {summary:string;check:string;reference?:{author:string;sentence:string}};

// Offer a reply only to a complete, current question, never a model's
// paraphrase or an isolated fragment of a longer request.
export function answerEligible(draft:VisitDraft, text:string, question:string) {
  const note=text.trim();
  if(draft.question || draft.reason || draft.actions.length || draft.handoff.active || needsIndividualReview(draft)) return false;
  if(note.length>280 || !/^[^?？]+\?$/.test(question) || note.split(/[?？]/).length!==2 ||
    interviewCaution(note) || privateAttribution.test(note.replace(/\s/g,'')) ||
    introduction.test(note) || requestHold(note) || separateQuestion(note)) return false;
  const start=note.indexOf(question);
  return start===0 || (start>0 && /[.。!！\n]\s*$/.test(note.slice(0,start)));
}

export function guidelineQuestion(question:string) {
  const topic=question.replace(/\s/g,'');
  return /성인/.test(topic) && /근력|유산소|신체활동/.test(topic) &&
    /권장|권하|권고|기준|지침|WHO/i.test(topic) && !/미성인|청소년|아동|수업|강습|가격|비용/.test(topic);
}

// These are planning prompts or routes to a local decision maker, never
// facility policy, exercise instructions or an agreement to act.
const replies:Array<Answer & {matches:RegExp[];subject?:RegExp;exclude?:RegExp}>= [
  {matches:[/재개|다시시작|다시이어|다시운동/, /계획|미리|일정|날짜|시점|시간표/],
    summary:'다시 시작할 날과 그날 일정이 맞지 않을 때의 대안을 미리 정해 둘 수 있어요.',
    check:'일정표에서 가능한 날과 예비 날짜를 하나씩 골라 보세요.'},
  {matches:[/목표|계획/, /재검토|다시(?:살펴|정하|검토|세우|잡|조정)|조정할/],
    summary:'여건이 달라지면 기존 목표에서 유지할 부분과 바꿀 부분을 나눠 볼 수 있어요.',
    check:'새 일정에서 실제로 낼 수 있는 시간과 기존 계획을 비교해 보세요.'},
  {subject:/대여|빌리|빌린|빌릴|장비|기구|라켓|용품/,matches:[/반납|돌려(?:주|줘|드)/, /언제|어디|시간|전에|후에|일찍|늦|장소|마감/],
    summary:'반납 가능한 시간과 장소는 대여처에서 정합니다.',
    check:'대여 담당자에게 원하는 시각에 반납할 수 있는지, 어디에 맡겨야 하는지 물어보세요.'},
  {matches:[storageQuestion],
    subject:/보관|안내데스크|안내소|접수처|체육관|체육시설|수영장|운동장(?!비)|헬스장|빙상장|암벽장|스포츠센터/,
    exclude:/수리|수선|고치|고쳐|고장|정비|세탁|빨래|세척|청소|교체|교환|갈아|분실|습득|배송|택배|폐기|처분|버리|비용|가격|요금|유료|무료|얼마|대금|수수료|보관료|이용료|반납|대여|빌리|빌린|빌릴|인계|전달|배달/,
    summary:'물품을 맡길 수 있는지와 보관 장소는 시설마다 달라요.',
    check:'방문할 시설의 안내 데스크에 맡길 물품과 보관할 시간을 알려 주고, 보관 가능 여부와 찾는 장소를 확인하세요.'},
  {subject:/동작|수업|배운|자세|스트레칭/,matches:[/종이|인쇄|출력물|서면|순서표|그림|자료/, /받|주실|주나요|주시|있나요|있을까|구할/],
    summary:'수업 내용을 다시 볼 자료가 있는지, 원하는 형식으로 받을 수 있는지 확인이 필요해요.',
    check:'동작을 알려 준 지도자에게 필요한 부분과 받을 형식을 말씀해 보세요.'},
  {matches:[/거리|몇미터/, /바퀴|트랙|코스|경로/, /어디|확인|알수/],
    summary:'현장 안내도에서 걷거나 달릴 경로에 표시된 거리를 찾아보세요.',
    check:'표시가 없으면 시설 관리처에 이용할 경로의 출발점과 도착점을 알려 거리를 확인하세요.'},
  {subject:/수업|강습|강좌|수강|모집|초급반|중급반/,matches:[/빈자리|잔여석|공석|대기자|대기신청|남은자리/],
    summary:'해당 수업의 모집 공지에서 신청 방법과 접수처를 찾아보세요.',
    check:'원하는 수업과 시간대를 알려 주고, 자리가 없으면 대기 신청이 가능한지 물어보세요.'},
];

export function practicalAnswer(question:string,note:string) {
  const focus=question.replace(/\s/g,'');
  const context=note.replace(/\s/g,'');
  if(/연구|논문|효과|수강료|환불|주차장/.test(focus)) return;
  const choices=replies.filter(r=>(!r.subject || r.subject.test(context)) &&
    !r.exclude?.test(context) && r.matches.every(pattern=>pattern.test(focus)));
  if(choices.length!==1) return;
  const {summary,check}=choices[0];
  return {summary,check};
}

// Render only a bundled statement. Search metadata and citations belong
// in the professional view, not the member's record.
export function referenceAnswer(result:Review, hit:Review['hits'][number]):Answer|undefined {
  if(result.status!=='answer' || result.conflict || editionState()!=='active' ||
    result.review_through!==edition.through || result.snapshot?.registry!==edition.registry ||
    result.snapshot.registry_sha256!==edition.registry_sha256 ||
    result.snapshot.claims_sha256!==edition.claims_sha256) return;
  const row=edition.rows.find(r=>r.id===hit.id && r.sentence===hit.sentence &&
    r.version===hit.version && r.location===hit.location && r.url===hit.url &&
    r.sentence.endsWith(' ['+hit.source_id+'/'+hit.id+'@v1]'));
  if(!row) return;
  const sentence=row.sentence.split(' [')[0];
  return {summary:'일반 기준입니다. '+sentence,reference:{author:row.author,sentence},
    check:'개인에게 맞는 목표는 현재 활동량과 운동 제한을 담당자와 확인한 뒤 정하세요.'};
}
