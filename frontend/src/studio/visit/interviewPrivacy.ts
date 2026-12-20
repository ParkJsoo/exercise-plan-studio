const sensitive=/사번|(?:회원|직원|고객|환자)(?:번호|코드|아이디|id|명|식별)|비공개|비밀|암호|도어[록락]|패스워드|상담용으로만|비공유|내부|상담자|개인정보|개인메모|연락처|전화번호|(?<!동작)이름|성명|실명|주소|\d{2,3}[-.]?\d{3,4}[-.]?\d{4}|\d{6}-?\d{7}|@/i;
// 비번 can also mean an off-duty day. Look for access or credential cues.
const passcode=/(?:출입|현관|공동문|잠금|사물함|보관함|열쇠|자물쇠|계정|로그인|와이파이).{0,8}비번|비번(?:은|이|을|만|도|으로)?(?:[:=]|(?![0-9]{1,2}일)[0-9]|[공영일이삼사오육칠팔구]{3})/;
const withhold=/(?:공유|전달|공개|기재|포함|기록)하지(?:않|말|마)|(?:안내문|전달본|결과지|문서|기록지).{0,24}(?:(?:쓰|적|넣|옮기|남기|싣)지(?:않|말|마)|빼|제외)/;
export function privateInterview(text:string) {
  const compact=text.normalize('NFKC').replace(/\s/g,'');
  return sensitive.test(compact) || passcode.test(compact) || withhold.test(compact);
}
export const privateAttribution=/담당|기록[:=]|작성자|기록자|방문자|내담자|신청인|신청자|상담기록|개인기록|의무기록|식별자|비밀번호|신분증|차트|아이디|관리용|코치|트레이너|강사|선생|보호자/;
