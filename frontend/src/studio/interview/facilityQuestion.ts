// Offer an editable wording only for a single, explicit facility inquiry.
export function facilityQuestion(raw:string) {
  const match=/^(?:오늘은?\s*)?(?:(평일|주말|공휴일|토요일|일요일)\s*)?(요금|회비|이용료|운영 시간|이용 시간)(?:이|만|은|는|가)?\s*(?:궁금해요|궁금합니다|문의|알고 싶어요)[.?!？]?$/.exec(raw.trim());
  if(!match)return;
  const subject=[match[1],match[2]].filter(Boolean).join(' ');
  return subject+(/시간|금$/.test(subject)?'은':'는')+' 어디서 확인하나요?';
}
