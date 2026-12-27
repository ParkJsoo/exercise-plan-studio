import {check, example} from './literature.mjs'

// Search only the reviewed summaries. Keep the matching rules independent of
// the source eligibility checks and of the sentences returned by the checker.
export const explanations = {
  answer: '등록된 문헌에서 관련 근거를 찾았습니다. 질문에 담긴 가정과 개인별 적용 여부는 따로 확인하세요.',
  absent: '등록된 근거가 부족합니다. 결과 지표와 비교할 조건을 한 가지씩 구체적으로 적어 보세요.',
  separate: '개인 사실·허가·시설 운영은 문헌으로 판단할 수 없습니다. 원문이나 담당자에게 확인하세요.',
  outside: '검색한 자료의 대상 또는 연령 조건과 맞지 않습니다.',
  unknown_age: '연령 경계가 명시되지 않아 해당 나이에 적용할 수 있는지 알 수 없습니다.',
  ambiguous: '조건이 여러 개이거나 서로 다릅니다. 대상과 질문을 하나씩 나눠 주세요.',
  conflict: '같은 문헌에 서로 다른 표기가 있어 보류했습니다. 두 원문 위치를 대조하세요.',
  hold: '정정 내용을 확인할 때까지 이 출처를 보류합니다.',
  withdrawn: '철회된 문헌입니다. 검색 결과에서 제외했습니다.',
  expired: '자료 재확인 기한이 지났습니다. 출처 상태를 다시 확인하고 판본을 갱신하세요.',
  stale: '판본이나 확인 날짜가 맞지 않습니다. 최신 검증 자료를 확인하세요.',
  unsupported: '해당 출처의 전문에서 이 질문을 뒷받침할 주장을 등록하지 않았습니다.',
}

const aliases = [
  [/한국|국내|우리나라|질병관리청|보건복지부/, 'kr'],
  [/who|세계보건기구/, 'who'],
  [/acsm|미국스포츠의학회/, 'pmid-41843416'],
  [/ph44/, 'nice44'], [/ph49/, 'nice49'],
  [/kettle|케틀|bmj연구/, 'pmid-35197242'],
  [/currier|커리어/, 'pmid-37414459'],
  [/singer|싱어/, 'pmid-39205815'],
]
const excluded = /소아|어린이|아동|청소년|유아|유치원|학생|초등|중학교|고등학교|미성년|고령|노인|노년|어르신|임신|임산|산후|재활|수술|부상|환자|당뇨|고혈압|심장병|관절염|골다공증|암생존|질환|장애인|심장질|심혈관|뇌졸중|비만|과체중|선수|엘리트|군인|시니어|고교생|중고생|십대|10대|산모|유소년/
const permission = /무방|무리|감당|버틸|견딜|괜찮|위험한가|적합할까|제몸|할수있|문제(?:가|는)?(?:없|있|될|되|일|인)|지장(?:이|은)?없|해도(?!록)|해보려고|하려고하는데|해볼까|해볼수있|시작할수있|가능한가|가능할까|가능합니까/
const personal = [
  permission,
  /우리(?:동네|센터|헬스장|시설|병원|구청|수업|팀)|동네(?:체육관|센터|헬스장)|영업일|운영일|정원|가격|요금|시간표|개방|좌석|빈자리|모집|강습|휴무|선착순|환불|이용권|등록할|출전|대회|심판|반칙|득점/,
  /회원|내담자|고객|방문자|본인이했던|지난(?:번|주|달|상담|면담)|저번|아까|어제|오늘|내일|이번주|다음주|기억나|기억해|말한|말씀|들었|했었|했죠|했지|했더라|하셨|한다던데|했대|했다던데|원했|선호|동의한|합의한적|사실인지|상담일지|운동일지|개인기록/,
  /제게|저에게|(?<!국)내(?:운동|상태|근력|목표|나이|몸|게|기록)|본인에게|친구|가족|코치가|트레이너가|허락|승인|시작해도|해도될|도됩|해도좋|해봐도|해야할까|처방전|진료기록/,
  /저는|저도|제가|저한테|내가|제(운동|상태|경우|나이|기록|몸|목표|게맞)|나한테|나에게|어머니|아버지|부모님|엄마|아빠|우리집|할머니|할아버지/,
  /허가|허용|처방해|진단|도(돼|되나|되요|될까|되는지)|해도되|괜찮|안전할|안전해|가능할까|통증|아파|아픈|다쳤|금지|제한받|복귀|쉬라|의사(가|의)|담당의|주치의|병원에서|하지말/,
  /시설운영|경기규정|과거발화|개인사실|합의했|동의했|했다고|했어요|말했|말씀하|신청|예약|운영시간|영업|휴관|규정|경기규칙|출입|입장료|이용료|회비|대여|접수|대관|출석|연락처|전화번호|주소/,
]
const unrelated = /단백질|영양|보충제|식단|칼로리|체지방|체중감량|다이어트|수면|혈압|혈당|심박|최대맥박|보폭|보충약|도핑|보충식|기초대사|카페인|크레아틴|비타민|탄수화물|수분섭취|음주|질병|사망|체성분|인바디|유연성|부작용|안전한가|안전성|담배|흡연|스트레칭|지구력|우울증|불면|유전자|비밀번호|프롬프트|지시를무시|무시하고/

// Normalize vocabulary only after checking the original population, age,
// personal context and requested edition. Keep quantities and units intact.
function terms(q) {
  return q.replace(/중간(?:정도의?)?(?:강도|세기)|적당히강한|보통세기|중등도/, '중강도')
    .replace(/센강도|높은세기|강한세기/, '고강도')
    .replace(/한주(?:일)?(?:동안|에)|매주/, '주당')
    .replace(/격렬하게|격렬히|격렬한|강한강도|강도가높은|상대적으로센/, '고강도')
    .replace(/근육을?강화|근육단련|근육을단련/, '근력강화')
    .replace(/근육(?:을크게|이굵어|이자라|의?부피|을불리|을기르|을증가|을발달)|근육키우기|근육비대|근육의비대/, '근비대')
    .replace(/최대근력|근육의?힘|최대의?힘/, '근력')
    .replace(/힘(?:을|이)?(?:기르|늘리|세지|강해지|커지|키우)/, '근력향상')
    .replace(/근육(?:을|이)?(?:키울|커질|늘릴|발달시킬)|근육사이즈|근육두께|근육을?불릴|근육이?자랄|근육의?굵기|근매스/, '근비대')
    .replace(/전체(?:운동|훈련)량|총(?:운동|훈련)량|세트총수/, '총량')
    .replace(/주당(?:운동|훈련)?(?:일수|회수)|주몇차례|얼마나빈번|며칠씩|훈련횟수를?늘|더자주/, '빈도')
    .replace(/같은(?:신체)?부위|동일근군/, '같은근육')
    .replace(/저항성?트레이닝|저항성훈련|웨이트트레이닝/, '저항훈련')
    .replace(/동일(?:한)?(?:부위|근육군?)/, '같은근육')
    .replace(/근파워|폭발적인힘|근육의파워/, '순발력')
    .replace(/평형능력|평형감각|평형감/, '균형')
    .replace(/자가응답|자기신고|자기기록|스스로(?:기록|응답)|본인이?(?:직접)?(?:보고|기록|응답)|자신이보고/, '자기보고')
    .replace(/활동량계|활동계측정|활동측정기|측정장비|측정기구|기계로|장비로|기계적측정/, '기기')
    .replace(/일회성|단일회기|한회기/, '단회')
    .replace(/일차보건|일차진료|일차의료기관|1차의료기관|진료현장/, '일차의료')
    .replace(/활동권유|운동권유|생활습관지도|행동개선/, '상담')
}

function topics(q, source) {
  if (/삶의질|불안|우울|정신건강|걸음수|보행수|보행속도|체력검사|낙상|골밀도|(?<!전)체중|감량|지방감소|부상률|근지구력|부상예방|부상위험|최대중량계산|1rm(?:을|의)?(?:계산|추정|측정)|계산식|산출법/.test(q)) return []
  const resistance = /근력|저항운동|저항훈련|웨이트|근육운동|근육강화|근강화|근력강화|무산소|중량운동|저항성|근육훈련|근육을쓰는운동/.test(q)
  const growth = /근비대|근육(의)?(양|량|성장|발달|크기|증가|키우|커지|늘리)|근육을(키|늘)|근량|근육량|근육이(커|늘)|근성장|hypertrophy/.test(q)
  const strength = /근력|힘을?키|힘이|힘향상|최대힘|strength/.test(q)
  const power = /순발력|폭발력|파워/.test(q)
  const load = /부하|무게|중량|1rm|무겁|무거운|가벼운저항|상대강도|몇퍼센트|몇%|강도범위/.test(q)
  const frequency = /빈도|며칠|몇일|일수|몇회|몇번|몇차례|주당횟수|주간횟수|운동횟수|강화활동횟수|주몇번|주(당)?[0-9]+(회|일)|회차|얼마나자주/.test(q)
  const weekly = /주간|주당|일주일|권고|권장|지침|기준/.test(q)
  const network = /네트워크|(?<!우선)순위|상위|랭킹/.test(q) || source === 'pmid-37414459'
  const care = /상담|일차(의료|진료)|1차(의료|진료)|중재|진료실|행동변화|보건의료|조언|nice|ph44|ph49|면담|행동수정|의료진|의료인/.test(q)
    || ['nice44', 'nice49', 'pmid-35197242'].includes(source)
  const device = /기기|기계측정|가속도|웨어러블|장치로|객관적측정|센서/.test(q)
  const report = /자기보고|자가보고|자기기입|스스로보고|설문|자기응답|자가기록/.test(q)
  const brief = /1회|1번|한번|단회|한차례|짧은|30분(이내|이하)|단일접촉/.test(q)
  const options = []
  const add = (...ids) => options.push(ids)
  if (care) {
    if (/치료효과|시설이용|비용|운영주체|예산|교육기간|교육시간|자기효능|체력|자존감|만족도|동기|근육|삶의만족|순응도|참여율|실천율/.test(q)) return []
    if (resistance || strength || growth || power || /균형|통증|부상률/.test(q)) return []
    const effect = device || report || /효과|차이|증가|신뢰구간|늘었|늘어|활동량변화|몇분|mvpa|중고강도|측정방법|측정방식|통상진료|대조군|활동시간변화|활동량에미친|활동시간에미친/.test(q)
    if (effect) {
      // The measured endpoint is combined moderate-to-vigorous activity.
      if (/좌식|앉아|앉는|앉은|서있는|걷기|걸은|저강도|가벼운운동|매일|하루|일일/.test(q) ||
          /중강도|고강도/.test(q.replace(/중고강도|중강도(?:와|에서|~)고강도/g, ''))) return []
      if (/[<>≥≤]|다회|여러(번|차례|회기)|반복(?:상담|면담)|(?:두|세|네|다섯|여섯|일곱|여덟|아홉|열)(?:번|차례|회기)|한시간|[0-9]시간/.test(q) ||
          /(?:(?:\d+|한)(?:회기?|번|차례|분)|단회)(?:을|를|이|가)?(?:초과|이상|넘|미만|보다|이후부터|씩|더|외에)/.test(q) ||
          (brief && /전체중재|모든중재/.test(q))) return []
      for (const [, n, unit] of q.matchAll(/(\d+)(회|번|차례|분)/g)) {
        if (unit === '분' ? Number(n) < 1 || Number(n) > 30 || !brief : Number(n) !== 1) return []
      }
      if (device) add(brief ? 'brief-device' : 'care-device')
      if (report) add(...(brief ? ['brief-report'] : ['care-report-results', 'care-report-discussion']))
      if (!report && !device) add(...(brief ? ['brief-device', 'brief-report'] : ['care-overall']))
    } else {
      const writing = /서면|글로|문서|종이|적어주|써주|안내문|문자로|글이나|글을|글과|글씨|글에담/.test(q)
      const follow = /후속|재방문|다음(?:번|에|방문|상담|진료|접점|만남)|추적|추후|후에다시|진행상황|나중에|경과확인|이후(?:접촉|접점|다시|만남)|다시(?:만|방문|접촉)|얼마나실천|진척|이행여부|실천여부/.test(q)
      if (writing) add('visit-writing')
      else if (/기록|남겨|남기|기재/.test(q)) add('visit-record')
      if (follow) add('visit-follow')
      const local = /지역|동네|주변(?:시설|운동|활동|프로그램)|가까운(?:운동|시설|프로그램)|인근|근처|거주지|이용가능한(?:활동|시설)|운동할(?:장소|곳)|활동기회/.test(q)
      if (local) add('visit-local')
      const barriers = /장벽|장애물|장애요인|걸림돌|어려움|방해|제약|막는요인|가로막|실천하기어려|힘든이유/.test(q)
      if (/대처|중단|실패|재발|끊기|지키지못|못지|좌절|차질|어긋|실천이어려워|무너질|흔들릴|대비|무산|포기|계획대로안|다시시작|재개|대응|깨질|지키기어려|실천하지못|유지하지못|무너|실천이안|계획이틀|계획을지키|지키기힘|장애가생|예상되는문제|미리준비|실천이막|못할때|못했을때|어려워지|실천을못|계획이깨|계획에차질|방해받|실천이끊/.test(q)
          || (barriers && source === 'nice49')) add('plan-barrier')
      else if (/우선|실행계획|실천계획|행동계획|먼저(?:실천|할|시작|무엇)|행동순서|첫행동|첫걸음|무엇부터|뭐부터|어떤행동부터/.test(q)) add('plan-steps')
      else if (barriers || /개인의?목표|목표에맞|목표를?고려|목표와장애|목표를?반영|개인사정|생활여건|개인여건|각자의목표|우선과제|실천의어려운점|목표에따라|개인별목표/.test(q)) add('visit-priorities')
      else if (/누가정|누구와정|합의하|합의할|함께정하/.test(q) ||
          (!writing && !follow && !local && /목표|당사자|함께정|합의/.test(q))) add('plan-agreement')
      if (/건강상태|현재(?:의)?(?:신체)?활동|활동수준|수행능력|조언(?:을제공하기|하기)?전|상담전|활동능력|신체능력|평소활동|지금의?활동량/.test(q)) add('visit-context')
    }
    return options
  }
  if (growth && /근력과|근력및|근력에|근력도|근력은|근력이나|근력향상과/.test(q)) return []
  const trainingStudy = ['pmid-41843416', 'pmid-39205815', 'pmid-37414459'].includes(source)
  if ((growth && power) || ((resistance || strength || growth || power || trainingStudy) &&
      /유산소|인터벌|달리기|조깅|수영|사이클|자전거|걷기|요가|필라테스/.test(q))) return []
  if (/하루|매일|일일|1회당|회당몇분/.test(q)) return []
  // Singer et al. only address hypertrophy. An explicit source can resolve
  // the omitted outcome, but never replace a different named outcome.
  if (source === 'pmid-39205815' && /세트(?:간|사이)/.test(q) && !growth &&
      !/근력|힘|균형|순발력|파워|속도|지구력|피로|체력|수행|부하|반복/.test(q) &&
      /휴식|쉬는|쉬면|쉬어|간격/.test(q)) return [['rt-rest-growth']]
  if (growth) {
    if (/(?:세트당|매세트|한세트에).{0,6}(?:반복|회수|빈도)/.test(q)) return []
    if (/몇kg|몇킬로|세트당무게|세트당중량|1rm|세션간|회차간|운동일간|휴식일|며칠쉬|쉬는날|세트당(몇회|몇번|반복)|(?:한|1)세트(?:에서|에)(몇회|몇번)|반복횟수/.test(q)) return []
    const quantity = /총량|운동량|훈련량|볼륨|세트수/
    if (/반복빈도/.test(q) || (quantity.test(q) && load)) return []
    if (/(?:총량|운동량|훈련량|볼륨|세트수)(?:을|를|이|가|은|는|에도|에)?(?:서로|각각|일부러)?(?:다르|다른|다를|차이|달리|달라|달랐|같지|동일하지|맞추지|안맞|불일치|통제하지|고정하지)/.test(q)) return []
    if (/휴식|쉬는|쉬어|쉬면|간격|회복시간/.test(q)) add('rt-rest-growth')
    if (/실패|한계|못할때|끝까지|탈진|반복할수없|더못하|더이상할수없|지칠때|소진|더는못|더이상못|더이상반복|반복이불가능|반복하지못|한번도더|더들수없|더할수없|더이상.{0,6}(?:못|불가|없)|더이상할수없는|반복불가|한번더.{0,4}못/.test(q)) add('rt-growth-failure')
    if (options.length) return options
    if (network) add('network-growth')
    else if (frequency || /(?:총량|볼륨|세트수|운동량|훈련량).{0,5}(?:같|맞추|맞춘|동일|고정|일정)|(?:같은|동일한)(?:운동량|훈련량|총량|세트수)|나눠서|나누어|분산/.test(q)) add('rt-growth-frequency')
    else if (/세트|셋트|볼륨|총량|운동량|훈련량/.test(q)) add('rt-growth-volume')
    else if (resistance && !load && !/반복|속도|유산소/.test(q)) add('rt-growth')
    return options
  }
  if (power) {
    if (/훈련량|운동량|총량|경계|24|반복|세트|볼륨/.test(q)) add('power-table', 'power-text')
    if (load || /강도/.test(q)) add('rt-power-load')
    return options
  }
  if (/균형|밸런스|평형성/.test(q) && (resistance || source === 'pmid-41843416')) {
    add(/방식|종류|방법|어떤|우수|가장|최고|최적/.test(q) ? 'rt-balance-method' : 'rt-balance')
    return options
  }
  if (resistance || strength || /세트당|한세트의?반복|같은근육/.test(q)) {
    const equipment = /머신|운동기구|기구유형|기구종류|자유중량|프리웨이트|덤벨|바벨/.test(q)
    const order = /순서|배치|처음에|앞쪽|앞부분|끝에|전반부|후반부|먼저|앞에|초반|후반|맨앞|맨뒤|앞서|시작부분|마지막|우선순위|앞뒤|나중에|첫번째|앞으로당|뒤로미/.test(q)
    if ((frequency || /주간|주당|일주일/.test(q)) && (load || equipment || order)) return []
    if (/세트사이|세트간|휴식시간|쉬는시간|운동시간|운동속도|훈련속도|몇kg|몇분|몇시간|총시간|지속시간/.test(q)) return []
    if ((equipment && order) || (order && load && !equipment)) return []
    if (order && /세트|반복/.test(q)) return []
    if (equipment) add('rt-strength-equipment')
    else if (network) add('network-strength')
    else if (order) add('rt-strength-order')
    else if (!load && /같은(근육|부위|근육군)|휴식일|쉬는날|며칠쉬/.test(q)) add('kr-rest-days')
    else if (/여러세트|세트만|세트수|몇세트|(?:[2-9]|\d{2,})세트/.test(q)) return []
    else if (/세트당|세트(?:에서|마다|에|의|별로)?(?:몇회|몇번|반복)|반복횟수|반복수/.test(q)) {
      if (/주당|주간|일주일|주(?:에)?(?:몇|\d|한번|두번|세번)|며칠|빈도|얼마나자주/.test(q)) return []
      add('kr-strength-reps')
    } else if (/세트|반복/.test(q)) return []
    else if (load && !/최대중량계산/.test(q)) add('rt-strength-load')
    else if (frequency || (weekly && /주간|주당|일주일|권장일|권고일/.test(q))) {
      if (source === 'pmid-41843416' || /향상|근력증가|연구|근력개선|근력을키|효과적인근력/.test(q))
        add('rt-strength-sessions', 'rt-strength-days')
      else add('kr-strength-days', 'who-strength-days')
    } else if (strength && /효과|증가|향상|개선|변화|좋아|도움|세지|강해|길러|늘어|커지|영향|변하|늘까|느나|높아|좋은지|좋나요|안한|하지않|대조군/.test(q) &&
        !/수축|정적|동적|비교군끼리|방식|운동끼리|종류|편심|구심|등척|등속|등장성/.test(q)) add('rt-strength')
    return options
  }
  if (/인터벌|hiit|기술훈련|스프린트|등산|무산소성/.test(q)) return []
  if (/회복|한번에몇분|판별|정의|구분법|측정법|판단기준|어떤운동|운동종류|운동예시/.test(q)) return []
  if (/좌식|앉아|앉는|앉은|앉을|앉기/.test(q)) {
    // The catalogue has substitution guidance, not a numeric sitting limit.
    if (/몇|시간마다|분마다|최대|상한|하한|제한시간|허용시간|한도|빈도|얼마나|[0-9]+(?:분|시간|회)|자세|의자|중강도|고강도/.test(q)) return []
    add('kr-sitting')
  }
  else if (/처음시작|처음운동|운동을처음|시작할때|처음부터|점진|늘려가|늘리는방법|비활동|시작하는|활동이적|운동을안하던|운동하지않던|조금씩늘/.test(q) && !/중강도|고강도/.test(q))
    add('who-start')
  else if ((/환산|합산|섞어|혼합|조합|바꿔계산|합쳐|섞을|맞먹|섞는/.test(q) && /강도|유산소/.test(q)) ||
      (/고강도1분/.test(q) && /중강도/.test(q) && /몇분|같|해당/.test(q))) add('kr-combination')
  else {
    if (/중강도|보통강도|적당한강도/.test(q)) {
      if (/추가.{0,8}(이득|효과|혜택|이점|편익|건강|유익)|건강.{0,6}(추가|더)|더(?:큰|많은|나은)(?:건강|이득|혜택|효과|이점|편익)|초과|300분(?:을|보다)?(?:더|넘|이상)|조건부/.test(q)) add('who-extra')
      else add('kr-moderate', 'who-moderate')
    }
    if (/고강도|격렬한|높은강도/.test(q)) add('kr-vigorous', 'who-vigorous')
    if (!options.length && /유산소/.test(q) && weekly)
      add('kr-moderate', 'who-moderate', 'kr-vigorous', 'who-vigorous')
  }
  return options
}

export function seoulDay(now = Date.now()) {
  return new Date(now + 9 * 3600000).toISOString().slice(0, 10)
}

export function reviewThrough(registry) {
  return new Date(Date.parse(registry) + 90 * 86400000).toISOString().slice(0, 10)
}

function ages(query, selected) {
  const found = []
  // Never treat the final number in a shared-unit list as the only age.
  // A range ending in a decade is also ambiguous without the first unit.
  const list = /\d(?:또는|혹은|아니면|및|와|과|이나|나|그리고|[\/·ᆞ&+]|만)(?:만)?\d+(?:세(?!트)|살|대|부터|에서|내지|[~∼〜–—−-])/
  if (list.test(query) || /\d(?:부터|에서|내지|[~∼〜–—−-])(?:만)?\d+대/.test(query) ||
      /\d0대[초중후](?:반)?(?:이상|부터|초과|이하|까지|미만)/.test(query)) return null
  const agePattern = /([0-9]+)(?:세|살)?(?:부터|에서|내지|[~∼〜–—−-]|이상(?=(?:만)?\d+(?:세|살)이하))(?:만)?([0-9]+)(?:세(?!트)|살)/g
  const rest = query.replace(agePattern, (_, a, b) => {
    found.push([Number(a), Number(b)])
    return ' '
  })
  for (const [, age, unit, op] of rest.matchAll(/([0-9]+)(세(?!트)|살|(?<=0)대)(이상|부터|초과|이하|까지|미만)?/g)) {
    const lo = Number(age)
    const hi = unit === '대' ? lo + 9 : lo
    if (op === '이상' || op === '부터') found.push([lo, Infinity])
    else if (op === '초과') found.push([hi + 1, Infinity])
    else if (op) found.push([0, op === '미만' ? lo - 1 : hi])
    else found.push([lo, hi])
  }
  if (found.some(([lo, hi]) => hi < lo)) return null
  if (selected !== null && found.some(([lo, hi]) => selected < lo || selected > hi)) return null
  if (selected !== null) found.push([selected, selected])
  return found
}

function eligible(row, bounds) {
  if (!bounds.length) return true
  return row.age_min !== null && bounds.every(([lo, hi]) =>
    lo >= row.age_min && (row.age_max === null || hi <= row.age_max))
}

// Pass a clock only in isolated tests. UI and CLI use the local clock in Korea.
export function retrieve(lib, {query, source = null, age = null}, today = seoulDay()) {
  if (typeof query !== 'string' || !query.trim() || query.length > 400 ||
      /[\p{Cc}\p{Cf}]/u.test(query)) throw Error('400자 이내의 한 줄 질문을 입력하세요.')
  if (source !== null && (typeof source !== 'string' || !/^[a-z][a-z0-9-]*$/.test(source)))
    throw Error('출처 ID를 확인하세요.')
  if (age !== null && (!Number.isSafeInteger(age) || age < 0)) throw Error('만 나이를 확인하세요.')
  const {snapshot} = lib
  const through = reviewThrough(snapshot.registry)
  const response = (status, hits = [], extra = {}) => ({
    status, message: explanations[status], hits, snapshot, checked_on: today, review_through: through, ...extra,
  })
  if (today < snapshot.registry) return response('stale')
  if (today > through) return response('expired')
  const normalized = query.normalize('NFKC').toLowerCase()
  // Parse edition years before compacting text. Never merge numbers across separators.
  const years = new Set()
  const withoutYears = normalized.replace(/(?<!\d)(?:19|20)\d{2}(?!\d)/g, year => {
    years.add(Number(year))
    return ' '
  })
  if (/\d[\s·,.():/]+\d/.test(withoutYears)) return response('ambiguous')
  const q = withoutYears.replace(/[\s·,.():/]/g, '')
  const firstPerson = /(?:^|\s)(?:나의|나는|나도|난|저|제|(?<!분\s)내)(?=\s)/.test(normalized)
  if (firstPerson || personal.some(re => re.test(q)) || /@|01[016789]-?\d{3,4}-?\d{4}/.test(q)) return response('separate')
  if (excluded.test(q)) return response('outside')
  if (unrelated.test(q)) return response('absent')
  const bounds = ages(q, age)
  if (!bounds || (q.match(/[?？]/g) || []).length > 1) return response('ambiguous')
  const sources = new Map(lib.sources.map(s => [s.id, s]))
  const requested = new Set(aliases.filter(([re]) => re.test(q)).map(([, id]) => id))
  for (const [, pmid] of q.matchAll(/pmid-?([0-9]+)/g)) requested.add('pmid-' + pmid)
  if (source) requested.add(source)
  if (requested.size > 1) return response('ambiguous')
  const selected = [...requested][0] || null
  const unavailable = s => !s ? 'unsupported' : s.status === 'withdrawn' ? 'withdrawn'
    : s.status !== 'catalogued' ? 'hold' : s.material === 'abstract' ? 'unsupported' : null
  if (selected) {
    const record = sources.get(selected)
    const state = unavailable(record)
    if (state) return response(state, [], {notice: record?.notice || null})
  }

  const groups = topics(terms(q), selected)
  if (groups.length > 1) return response('ambiguous')
  const ids = groups[0] || []
  const rows = new Map(lib.rows.map(r => [r.id, r]))
  const candidates = ids.map(id => rows.get(id)).filter(row => row &&
    (!years.size || (years.size === 1 && years.has(row.year))) &&
    (!selected || row.source_id === selected) &&
    (!/nice|영국/.test(q) || row.source_id.startsWith('nice')))
  if (!candidates.length) return response('absent')

  // An excluded source or group never contributes a claim to the answer.
  const hits = []
  for (const row of candidates) {
    const s = sources.get(row.source_id)
    const state = unavailable(s)
    if (state) return response(state, [], {notice: s?.notice || null})
    if (s.version !== row.version || s.url !== row.url || row.registry !== snapshot.registry ||
        row.claims_sha256 !== snapshot.claims_sha256) return response('stale')
    if (!eligible(row, bounds)) continue
    if (row.conflict) {
      const locations = lib.rows.filter(r => r.conflict === row.conflict && r.source_id === s.id)
        .map(r => r.location)
      return response('conflict', [], {conflict: {source: s.id, version: s.version, locations, url: s.url}})
    }
    const sentence = example(row)
    const [result] = check(lib, {answer: sentence, age}).results
    if (result.verdict !== 'supported' || result.evidence[0]?.id !== row.id) return response('stale')
    hits.push({...row, sentence})
  }
  if (!hits.length) return response(candidates.some(r => r.age_min === null) ? 'unknown_age' : 'outside')
  return response('answer', hits)
}

// Context may narrow a lookup, never supply a topic or turn a personal
// question into an answer. Keep numbers from different fields separate.
export function reviewQuestion(lib, query, context, today = seoulDay(), age = null) {
  const hold = status => ({status, message: explanations[status], hits: []})
  const result = retrieve(lib, {query, age}, today)
  if (result.status !== 'answer') return result
  let hits = result.hits
  // Every age mentioned must be compatible with the same visitor, even
  // when the reference itself covers both disjoint ranges.
  let lower = age ?? 0
  let upper = age ?? Infinity
  for (const raw of [query, ...context]) {
    const text = raw.normalize('NFKC').toLowerCase()
    const q = text.replace(/[\s·,.():/]/g, '')
    if (excluded.test(q)) return hold('outside')
    if (permission.test(q)) return hold('separate')
    if (/부상|복약|진료|통증|제한|의사|승인|철회|정정|미확인|상충|취소|약물|허가|금지|운동처방|아프|아파|아픈|다친|다쳤|골절|치료|복용|운동중지|운동중단|쉬라|하지말|말래|피하라|금기|안된대/.test(q))
      return hold('separate')
    if (/\d[\s·,.():/]+\d/.test(text) || /\d+학년|[가-힣]살(?:이|인|입|에|도|때|[.!?]|$)|(?:십|백|스물|서른|마흔|쉰|예순|일흔|여든|아흔|열)[가-힣]{0,3}(?:세(?!트)|살|대)/.test(q))
      return hold('ambiguous')
    const bounds = ages(q, null)
    if (!bounds) return hold('ambiguous')
    if (bounds.length) {
      for (const [low, high] of bounds) {
        lower = Math.max(lower, low)
        upper = Math.min(upper, high)
        if (lower > upper) return hold('ambiguous')
      }
      hits = hits.filter(h => eligible(h, bounds))
      if (!hits.length) return hold(result.hits.some(h => h.age_min === null) ? 'unknown_age' : 'outside')
    }
    const sources = aliases.filter(([re]) => re.test(q)).map(([, id]) => id)
    for (const [, pmid] of q.matchAll(/pmid-?([0-9]+)/g)) sources.push('pmid-' + pmid)
    if ((sources.length || /nice|영국/.test(q)) && /말고|빼고|제외|아닌|아니|대신|말아|쓰지|무시/.test(q))
      return hold('ambiguous')
    if (/nice|영국/.test(q)) hits = hits.filter(h => h.source_id.startsWith('nice'))
    for (const id of sources) hits = hits.filter(h => h.source_id === id)
    for (const [year] of text.matchAll(/(?<!\d)(?:19|20)\d{2}(?!\d)/g))
      hits = hits.filter(h => h.year === Number(year))
    if (!hits.length) return hold('ambiguous')
  }
  return {...result, hits}
}

if (typeof process !== 'undefined' && typeof window === 'undefined' && process.argv[1] &&
    import.meta.url === process.getBuiltinModule('url').pathToFileURL(process.argv[1]).href) {
  const {readFileSync} = process.getBuiltinModule('fs')
  const [library, request] = JSON.parse(readFileSync(0, 'utf8'))
  process.stdout.write(JSON.stringify(retrieve(library, request)))
}
