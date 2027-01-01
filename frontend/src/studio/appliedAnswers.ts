import { floorLabel, type RepeatConditions } from './repeatConditions';
import type { comparisonFacts } from './comparisonAnswers';
import type { searchReport } from './searchReport';
import { questionWarning } from './chat/questionWarning';

export type AppliedChange={
  sessionId:string;
  repeat?:RepeatConditions;
  facts:ReturnType<typeof comparisonFacts>;
  report?:ReturnType<typeof searchReport>;
};

// Recognize only questions about the last applied comparison. Further edits
// and questions about other sessions still use the normal plan handlers.
export function appliedAnswer({facts,report,repeat}:AppliedChange,question:string){
  const q=question.normalize('NFKC').replace(/\s/g,'').replace(/[?!.]+$/,'');
  if(questionWarning(question))return;
  const topic=q.replace(/^(?:적용한뒤|적용후|변경후|바꾼뒤|바꾸고나서|그럼)(?:에는|에|엔)?/,'');
  if(/^(?:뭐가|무엇이|어떻게|어떤점이)?(?:달라졌|바뀌었|바꼈|변경됐)(?:어|어요|나|나요|요)?$|^(?:변경내용|달라진점|바뀐점|차이점)(?:은|이뭐야|알려줘)?$/.test(topic))
    return [facts.difference,report?.keep??facts.keep];
  if(/^(?:양보한점|양보한조건|단점|아쉬운점|확인할점)(?:은|이뭐야|이뭐예요)?$/.test(topic))
    return report?[report.cost,facts.cost]:[facts.cost];
  if(/^(?:어떤조건을지켰어|이전조건은|필수조건은|다시쓸조건은|어떤조건을유지했어)$/.test(topic))
    return repeat?[[...repeat.required.map(r=>r.must),repeat.floor && floorLabel(repeat.floor)].filter(Boolean).join(' · '),
      '같은 종류의 변경을 요청하면 다시 쓸 조건을 선택할 수 있어요.']:['다음 비교에 이어 쓸 필수 조건이 없어요.'];
  if(/^(?:유지한점|유지한조건|필수조건|지킨조건)(?:은|도|을지켰나요)?$/.test(topic))
    return [report?.keep??facts.keep];
  if(/^(?:주간|일주일|한주)(?:운동량|합계|전체시간)(?:은|는|이얼마야)?$/.test(topic))return [facts.week];
}
