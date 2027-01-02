const sensitive=/사번|(?:회원|직원|고객|환자)(?:번호|코드|아이디|id|명|식별)|비공개|비밀|내부|상담자|개인정보|개인메모|연락처|전화번호|(?<!동작)이름|성명|실명|주소|\d{2,3}[-.]?\d{3,4}[-.]?\d{4}|\d{6}-?\d{7}|@/i;
export const privateInterview=(text:string)=>sensitive.test(text.normalize('NFKC').replace(/\s/g,''));
export const privateAttribution=/담당|기록[:=]|작성자|기록자|방문자|내담자|신청인|신청자|상담기록|개인기록|의무기록|식별자|비밀번호|신분증|차트|아이디|관리용|코치|트레이너|강사|선생|보호자/;
