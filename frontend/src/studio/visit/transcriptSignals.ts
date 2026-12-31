import { privateInterview } from './interviewPrivacy';

export const uncertain = /아니|아닌|아뇨|아님|안\s|않|못|말고|없|금지|금물|무리|제한|주의|상한|통증|아파|불편|증상|진단|의사|중단|불가|어렵|미정|모르|이상|이하|미만|초과|최대|최소|정도|가량|[~∼～–—-]|또는|혹은|바꿔|정정|대신|거나|보류|싫/;
export const activity = /걷|걸어|걸었|걸음|산책|뛰|달리|운동|수영|자전거|등산|요가|헬스|조깅|계단|탁구|배드민턴|축구|필라테스|러닝/;
export const timeCue = /근무\s*후|환복|아침|점심|저녁|출근|퇴근|매일|직후|바로|식후|주말|오전|오후|[0-9]시|끝나|마치|한 뒤/;

// A noun phrase is a possible reminder, never an instruction, observation or clearance.
export const reminder = /^(?:(?:첫차|막차|버스|열차|출발|도착|개방|운영|이용|입장|예약|휴무|휴관|통로|체육관|헬스장|수영장|시설|강당|공원|운동장|복도|근무|퇴근|출근|준비물|대여|장비|교통|이동|가능|시간|요일|날씨|기상|주말|평일|위치|장소|일정|여부|과|와|및)\s*){0,12}(?:시간|시각|일정|운영일|요일|장소|위치|날씨|준비물|여부|경로|거리|시간표|개방|일자|날짜)$/;
export const privateContext = /메모|비밀|내부|상담자|개인정보|환자|병력|질환|진단|의료|상담센터|수술|처방|치료|복약|약물|혈압|혈당|투약|복용|검사결과|의무기록/;
export const placeNoun = /(?:집|거실|빈방|실내|야외|복도|통로|계단|공원|산책로|운동장|체육관|센터|회사|직장|헬스장|수영장|학교|마당|근처|체육실|강당|사무실|광장|트랙)$/;
export const thirdParty=/가족|엄마|아빠|부모|어머니|아버지|친구|남편|아내|아들|딸|동생|언니|오빠|누나|동료|배우자|보호자/;
export const pastActivity=/작년|예전|과거|지난|어제|한때|까진|전엔|했었|배웠|다녔/;

export const recalledQuestion=/(?:다고|라고|라)했(?:나요|죠|던가요)|말했(?:나요|죠|던가요)|아까.{0,15}했죠/;
export const reportedLimit=/안(?:됨|돼|된|됩|됐)|말랬|말라|쉬라|쉬랬|하랬|참으라/;
// A restriction in the background applies to the entire memo, even when
// only the last question is used to offer a reply or a source excerpt.
const symptomOrMedication=/뻣뻣|시큰(?!둥)|욱신|쑤시|쑤셔|접질|따끔|발목|진통제|항생제|감기약|(?<!예)약(?:을|도|은|먹|드|마시)|약국|[당땅](?:겨|기네|기는느낌|기는데|깁니다|김)/;

// A warning is a request for a separate interview, never a diagnosis.
const health=/건강|불편|아프|아파|아픈|아팠|아픔|답답|가슴|흉부|흉통|숨차|숨참|숨이|호흡|저리|저린|저려|울렁|불안|힘들|다쳤|수상|삐었|붓|부어|쓰러|실신|뻐근|찌릿|피로|두근|두통|척추|관절|질환|협심|심장|천식|당뇨|통증|증상|혈압|질병|병원|의사|무릎|허리|골절|어지|저림|부상|부종|다친|재활/;
const limit=/허가|허용|제한|금지|금물|금기|중단|중지|피하|삼가|주의|불가|보류|거절|원치|거부|원하지|하지말|말라고|하지않|안할|한번만|일회|오늘만|단발|금함|금합니다|말것|말래|못해|불허|이내|이하|미만|상한|최대/;

// Unlike a new interview answer, a professional's observation is already
// private. Check the clinical and exercise cues independently of privacy.
export function hasVisitLimit(text:string){
  // Resolve fee inquiries before joining words. In “런지 금함” or
  // “내일까지 금지” the last syllable and 금 belong to separate words.
  const compact=text.normalize('NFKC').replace(/궁금(?=합|하|한|함)/g,'문의')
    .replace(/(?:^|\s)(?:요금|방금|지금)(?=\s*(?:합|하|한|함))/g,' ')
    .replace(/\s/g,'').replace(/호흡을?확인|아파트|평일회비/g,'');
  return reportedLimit.test(compact) || symptomOrMedication.test(compact) || health.test(compact) || limit.test(compact) ||
    /금(?:함|하|한|합)|피하|수술|의료|처방|복약|약물|치료|혈당|투약|복용|병력/.test(compact);
}

export function interviewCaution(text:string) {
  const compact=text.normalize('NFKC').replace(/\s/g,'').replace(/아파트/g,'');
  if(privateInterview(text))
    return '이름·연락처나 내부 기록을 빼고 다시 작성하세요.';
  if(thirdParty.test(compact)) return '다른 사람에 대한 표현이 있습니다. 방문자 본인의 정보인지 개별 확인하세요.';
  const conflict=/정정|수정|변경|취소|상충|미확인|미정|대신|아니|말고|철회|설명만|결과만/;
  if(recalledQuestion.test(compact) || reportedLimit.test(compact) || privateContext.test(compact) ||
      symptomOrMedication.test(compact) || health.test(compact) || limit.test(compact) || conflict.test(compact))
    return '건강·제한, 보류 또는 정정에 관한 표현이 있습니다. 원문과 대조하고 해당 항목을 별도로 확인하세요.';
  return '';
}
