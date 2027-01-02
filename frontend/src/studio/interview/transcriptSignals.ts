import { privateInterview } from './interviewPrivacy';

export const privateContext = /메모|비밀|내부|상담자|개인정보|환자|병력|질환|진단|의료|상담센터|수술|처방|치료|복약|약물|혈압|혈당|투약|복용|검사결과|의무기록/;
export const thirdParty=/가족|엄마|아빠|부모|어머니|아버지|친구|남편|아내|아들|딸|동생|언니|오빠|누나|동료|배우자|보호자/;

export const recalledQuestion=/(?:다고|라고|라)했(?:나요|죠|던가요)|말했(?:나요|죠|던가요)|아까.{0,15}했죠/;
export const reportedLimit=/안(?:됨|돼|된|됩|됐)|말랬|말라|쉬라|쉬랬|하랬|참으라/;
// A restriction in the background applies to the entire memo, even when
// only the last question is used to offer a reply or a source excerpt.
const symptomOrMedication=/뻣뻣|시큰(?!둥)|욱신|쑤시|쑤셔|접질|따끔|발목|진통제|항생제|감기약|(?<!예)약(?:을|도|은|먹|드|마시)|약국|[당땅](?:겨|기네|기는느낌|기는데|깁니다|김)/;

// A warning is a request for a separate interview, never a diagnosis.
// Use the same signal before topic routing, when editing, and when rechecking old text.
export function symptomSignal(text:string) {
  const q=text.normalize('NFKC').replace(/[\s\u200B-\u200D\uFEFF]/g,'');
  const consciousness=/실신|기절|혼절|쓰러|(?:의식|정신).{0,16}(?:잃|없어지|없었|소실|끊|흐려|가물|나갈것|아득)|의식(?:이)?없/;
  const dizziness=/현기증|어질어질|어지러|어지럽|어지럼|휘청|눈앞(?:이)?(?:캄캄|깜깜|하얘|흐려)|앞이핑|핑(?:돌|도는|돕니)/;
  const breathing=/가슴(?:이|을)?(?:조이|답답|쥐어짜|두근)|숨(?:을|이)?(?:막|가쁘|쉬기힘|못쉬|못쉴|쉴수없|쉴수가없|쉬기어려|안쉬어)|호흡곤란|심계항진|흉통|두근거/;
  return consciousness.test(q) || dizziness.test(q) || breathing.test(q) ||
    /구역질|메스꺼|구토|식은땀|부상|다쳤|다친|골절|저림|부어|증상|금기/.test(q);
}
const health=/건강|불편|아프|아파|아픈|아팠|아픔|답답|가슴|흉부|흉통|숨차|숨참|숨이|호흡|저리|저린|저려|울렁|불안|힘들|다쳤|수상|삐었|붓|부어|쓰러|실신|뻐근|찌릿|피로|두근|두통|척추|관절|질환|협심|심장|천식|당뇨|통증|증상|혈압|질병|병원|의사|무릎|허리|골절|어지|저림|부상|부종|다친|재활/;
const limit=/허가|허용|제한|금지|금물|금기|중단|중지|피하|삼가|주의|불가|보류|거절|원치|거부|원하지|하지말|말라고|하지않|안할|한번만|일회|오늘만|단발|금함|금합니다|말것|말래|못해|불허|이내|이하|미만|상한|최대/;

export function hasExerciseLimit(text:string){
  // Resolve fee inquiries before joining words. In “런지 금함” or
  // “내일까지 금지” the last syllable and 금 belong to separate words.
  const compact=text.normalize('NFKC').replace(/궁금(?=합|하|한|함)/g,'문의')
    .replace(/(?:^|\s)(?:요금|방금|지금)(?=\s*(?:합|하|한|함))/g,' ')
    .replace(/\s/g,'').replace(/호흡을?확인|아파트|평일회비/g,'');
  return symptomSignal(text) || reportedLimit.test(compact) || symptomOrMedication.test(compact) || health.test(compact) || limit.test(compact) ||
    /금(?:함|하|한|합)|피하|수술|의료|처방|복약|약물|치료|혈당|투약|복용|병력/.test(compact);
}

export function interviewCaution(text:string) {
  const compact=text.normalize('NFKC').replace(/\s/g,'').replace(/아파트/g,'');
  if(privateInterview(text))
    return '이름·연락처나 내부 기록을 빼고 다시 작성하세요.';
  if(thirdParty.test(compact)) return '다른 사람에 대한 표현이 있습니다. 방문자 본인의 정보인지 개별 확인하세요.';
  const conflict=/정정|수정|변경|취소|상충|미확인|미정|대신|아니|말고|철회|설명만|결과만/;
  if(symptomSignal(text) || recalledQuestion.test(compact) || reportedLimit.test(compact) || privateContext.test(compact) ||
      symptomOrMedication.test(compact) || health.test(compact) || limit.test(compact) || conflict.test(compact))
    return '건강·제한, 보류 또는 정정에 관한 표현이 있습니다. 원문과 대조하고 해당 항목을 별도로 확인하세요.';
  return '';
}
