// A prerequisite or a request is not a completed authorization. Keep explicit
// "필요 없음" distinct and leave completed actions (e.g. 시행 중) alone.
const prerequisite=/(?:아직|현재)?(?:필요(?!(?:가|는)?없|하지않)|기다리|기다림|요청(?!없)|받기전|받을때까지|받아야|나야|확인(?:이?필요|해야)|(?:받은|받고난|난|된)?(?:후|뒤)에?(?:만|[^,，;]*(?:가능|(?:시행|시작|실시)(?!중|함|했|하고))))/;
const unresolvedPermission=/(?:아직|현재|당분간|잠시)?(?:전(?!체|달)|미확인|미결|미정|(?:만료|실효|거절|반려|취소|철회)(?!(?:되|하)지않(?:았)?(?:음|습니다|어요)$)|미발급|불확실|불분명|불명|모름|대기|보류|심사중|검토중|진행중|신청중|접수중|(?:받|나오?|떨어지|이뤄지|이루어지|되)지(?:는)?(?:않|못)|(?:못|안)(?:받|나|났|떨어|되|됐|됨|돼)|없(?:음|습|이|는|어)|미(?:허가|허락|승인|허용))/;
// An application or a receipt alone does not establish a decision.
const undecided=/(?:아직|현재)?(?:(?:확인|결정|통보|전달|발급|승인|접수)(?:중|전|대기|불가|(?:이|을|이아직)?(?:안|못)|(?:하|되|받|나)지(?:는)?(?:않|못))|(?:확인|결정|회신|답변|통보|발급|연락|응답)(?:이|을|은)?(?:아직)?(?:필요|대기|기다|없|오지않|오기전|받기전|받지못|미도착|전$)|(?:신청|요청)(?:은|이)?(?:접수|완료|제출)(?!(?:된|한|하고|되고|되었고|됐고)?(?:뒤|후|이후|다음)?(?:최종)?(?:승인|허가)(?:완료|됨|되었습니다|됐습니다|되었음|됐음)[!]*$))/;
// A note can name the person responsible for answering before reporting
// whether a decision has arrived.
const reviewer=/(?:(?:아직|현재)?(?:담당자|담당의|의사|의료진|병원|전문가|의료기관)(?:의|에게서|으로부터)?)?/;
const pendingResult=new RegExp(reviewer.source+'(?:'+[unresolvedPermission,prerequisite,undecided].map(r=>r.source).join('|')+')');
const decision=/(?:허가|허락|승인|허용)(?:여부|결과|회신|답변|통보|상태|확인여부|(?:유효)?기간|유효기한|기한)?(?:를|을|이|가|은|는)?/;
export const pendingPermission=new RegExp(decision.source+/(?:모두|둘다|전부)?/.source+pendingResult.source+'|미(?:허가|허락|승인|허용)');
export const sharedPending=new RegExp(/(?:모두|둘다|전부)/.source+pendingResult.source);

// Only route a whole, single-activity permission note to the per-activity
// check. Never suppress a second refusal, an unrecognized subject or a date.
export const scopedPermission=new RegExp(/^(?:걷기|보행|산책|사이클|(?:고정식|실내)?자전거)(?:은|는|의|에대한)?(?:아직|현재)?(?:의사|담당자)?/.source+
  decision.source+reviewer.source+
  '(?:'+undecided.source+')'+/(?:았|했)?(?:음|습니다|어요|함|했습니다|한상태|중|중입니다)?$/.source);
