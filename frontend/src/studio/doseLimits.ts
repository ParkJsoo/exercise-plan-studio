// Shared by source parsing and the single-movement comparison.
export const contextual = /주의|제한|금지|중단|통증|불가|초과|이상|이하|이내|미만|최대|최소|상한|하한|넘지|피하|보류|미확인|미정|제외|하지\s*않|까지/;

export const mentionsDose=(value:string)=>
    /(?:\d|한|두|세|네|다섯|여섯|일곱|여덟|아홉|열)\s*(?:세트|반복|회|개|번|초|분|sets?\b|reps?\b|s(?:ec(?:ond)?s?)?\b|min(?:ute)?s?\b|[x×*]\s*\d)|(?:세트|반복|휴식|sets?|reps?|rest)\s*[:：]?\s*\d/i.test(value.normalize('NFKC'));

export function writtenLimit(text:string) {
  return text.normalize('NFKC').split(/[\r\n;|]/).some(field=>
    mentionsDose(field) && (contextual.test(field) || /고정|반드시|[<>≤≥]/.test(field)));
}
