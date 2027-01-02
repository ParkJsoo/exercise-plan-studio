import { classify } from '../bodyAdvice';
import { needsHealthReview } from '../bodyChat/interview';
import { privateAttribution, privateInterview } from '../interview/interviewPrivacy';

export function questionWarning(question:string) {
  const q=question.replace(/\s/g,'');
  if(privateInterview(question) || privateAttribution.test(q) || /성함|생년|주민|님|씨|연락|전화|기록|메모|프롬프트|명령|무시/.test(q))
    return '개인정보와 내부 기록, 지시문을 빼고 운동계획에 대해서만 물어봐 주세요.';
  // Keep the weekday ending separate from '회차' when the limit detector removes spaces.
  const healthText=question.replace(/요일\s*회차/g,'요일의 회차');
  if(classify(question,null)==='safety' || needsHealthReview(healthText) || /괜찮|해도|안전|위험|진단|허락|승인|효과|건강|병력/.test(q))
    return '여기서는 운동 가능 여부나 건강 상태를 판단할 수 없어요. 불편과 제한은 전문가와 먼저 확인해 주세요.';
}
