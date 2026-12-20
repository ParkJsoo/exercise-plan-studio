// Match the entire request. A repair, fee or child-care question may use
// the same verb as a request to leave equipment at the front desk.
const item='(?:(?:접이식)?자전거|(?:운동)?가방|라켓|운동용품|운동장비|짐)[을를은는]?';
const desk='(?:안내데스크|안내소|접수처|보관함)에';
const location='(?:어디에?|어디서)';
const request='(?:맡기나요|보관하나요|(?:맡길|보관할)수있(?:나요|을까요)|(?:맡겨|보관해)도(?:되나요|될까요))';
export const storageQuestion=new RegExp('^(?:'+desk+item+'|'+item+'(?:'+desk+'|'+location+'))'+request+'[?]$');
