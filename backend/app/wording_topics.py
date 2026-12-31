"""Source-grounded follow-up topics and application-owned wording templates."""
import re

from .consultation_text import PAST, compact

# The model can choose a follow-up topic. Only render it if also grounded in
# this note. Never render free-form instructions in this field.
CHECKS = {
    "측정": (r"측정|검사|인바디|체중|체지방|근육량|재봤|수치",
           "결과지에서 측정 날짜와 단위를 살펴보세요. 지난 기록과 비교할 때는 식사나 측정 시간 등 조건이 같았는지도 확인하세요."),
    "신청": (r"신청|빈자리|정원|접수|등록|예약|수업|강습",
           "원하는 시간에 자리가 있는지, 신청은 어디에서 하는지 운영처에 먼저 문의해 보세요."),
    "배우기": (r"처음|배우|배워|해본적|써본적|들어본적|기구|장비|사용법",
            "처음에 어떤 부분이 낯선지 짚어 보세요. 이용할 곳에서 사용법이나 동작을 직접 안내받을 수 있는지도 확인하세요."),
    "강도": (r"힘든|숨|강도|속도|심박|맥박|빠르|가볍|세게(?!임)",
           "어떤 느낌을 기준으로 강도를 조절할지, 어떤 경우에 멈춰야 할지 담당자와 먼저 확인하세요."),
    "장소": (r"장소|어디서|어디에가|실외|야외|공원|체육관|운동장|수영장|공간|시설|얕은|날씨|비가",
           "이용하려는 곳의 운영 시간과 이용 조건을 미리 확인해 보세요."),
    "활동 기록": (r"활동량|걸음|기록|활동으로|운동으로|포함|측정기",
              "기록을 살펴볼 때 실제로 움직인 시간과 중간에 멈춰 있던 시간을 구분해 보세요."),
    "생활 리듬": (r"지치|육아|피곤|피로|녹초|바빠|바쁘|야근|교대|쉬는|돌보",
              "하루 일과를 떠올려 보고, 다른 일에 쫓기지 않고 여유를 낼 수 있는 때가 언제인지 살펴보세요."),
    "시간": (r"시간|일정|리듬|날짜|언제|\d분|출근|퇴근|근무|점심|아침|저녁|주말|회의|수업",
           "다음 일정까지 남는 시간에서 이동과 준비에 필요한 시간을 빼면 어느 정도 여유가 있는지 확인해 보세요."),
    "자료": (r"그림|그려|영상(?!보니)|동영상|사진|자료|설명서|시범",
           "동작을 알려 준 곳에 그림이나 영상으로 다시 볼 수 있는 자료가 있는지 문의해 보세요."),
    "휴식": (r"휴식|쉬는시간|얼마나쉬|쉬어야",
           "어느 때에 쉬어야 할지, 다시 시작할 때 무엇을 살펴야 할지 담당자에게 먼저 물어보세요."),
    "환경": (r"소음|소리|눈치|민망|시선이신경|방해|혼잡|붐비|울릴",
           "주변이 덜 신경 쓰이는 장소나 시간대가 있을지 먼저 살펴보세요."),
    "참여": (r"참여|참가|동호회|모임|같이|함께|친구|연습",
           "모임에 어떤 방식으로 참여할 수 있는지, 부담되는 부분은 조정할 수 있는지 먼저 물어보세요."),
    "비교": (r"비교|차이|똑같|바꿀지|할지.*할지|어느쪽|덜되는|더나은|더좋은",
           "두 방법을 비교할 때 무엇이 달라지는지, 그중 내게 중요한 점은 무엇인지 나눠서 살펴보세요."),
    "일상": (r".", "가장 마음에 걸리는 점을 하나 떠올려 보세요. 그 부분을 해결하려면 어떤 도움이 필요할까요?"),
}

# An intent requires a cue from every group. The model chooses among the
# matching labels, never a free-form instruction for the member.
CONTEXT_CHECKS = {
    "착용감": ((r"신발|운동화|착용|발볼|신었", r"조이|끈|헐거|들뜨|들떠|쓸리|맞는"),
        "어느 부분이 조이고 어느 부분이 들뜨는지 짚어 보세요. 조절해도 같은 부분이 불편한지 비교해 보세요."),
    "좌우 사용": ((r"오른손|왼손|양손|한손|양쪽|좌우", r"어색|번갈|바꿔잡|한쪽"),
        "양쪽을 비교할 때 어느 순간에 어색한지, 잡는 위치나 몸의 방향이 어떻게 다른지 살펴보세요."),
    "속도 유지": ((r"속도|페이스|빨라|느려", r"일정|달라|유지|리듬|빠르"),
        "속도가 달라지는 때를 떠올려 보세요. 그 전후에 동작의 리듬이 어떻게 바뀌는지 살펴보세요."),
    "지치는 시점": ((r"지쳐|지치|지친|힘들어", r"오래|끝까지|함께|같이"),
        "언제부터 힘이 드는지, 그때 하던 동작과 쉬는 시간이 어땠는지 떠올려 보세요."),
    "바닥 상태": ((r"젖은|미끄|이슬|빙판|비온뒤", r"길|바닥|잔디|땅|노면|공원"),
        "이용하려는 곳 바닥의 물기와 미끄러운 부분을 확인하세요. 다른 장소를 이용할 수 있는지도 살펴보세요."),
    "기록 비교": ((r"기록|일지|순위", r"비교|변화|지난번보다|어제보다"),
        "내 기록에서 어떤 변화를 보고 싶은지 정해 보세요. 비교할 때는 같은 항목을 같은 단위로 기록했는지 확인하세요."),
    "화면 수치 구분": ((r"남은|잔여", r"거리|시간|횟수", r"화면|표시|떴|기록"),
        "화면에서 남은 양과 이미 마친 양을 구분해 보세요. 각 항목이 무엇을 뜻하는지, 단위는 무엇인지도 확인하세요."),
    "식사와 활동 간격": ((r"식사|식후|공복|밥|간식|점심을?먹|아침을?먹|저녁을?먹", r"시간|간격|바로|직후|마자|운동전|운동후"),
        "식사와 활동 사이에 얼마나 시간이 있었는지, 그때 몸이 어떻게 느껴졌는지 함께 짚어 보세요."),
    "도움 유무와 동작 차이": ((r"잡아주|도와주|보조|혼자|기대|지지", r"힘이|힘을|수월|자세|동작|차이|다른"),
        "도움을 받을 때와 혼자 할 때 몸을 지탱하는 부분이나 힘이 들어가는 곳이 어떻게 달랐는지 떠올려 보세요."),
    "운동 기구 설정": ((r"단계|경사|속도|저항|기울기|무게", r"기구|머신|트레드밀|자전거|설정|조절"),
        "지금 사용하는 기구의 설정을 항목별로 확인하세요. 어떤 조건에서 힘들었는지 구분해 지도자와 상의해 보세요."),
    "한 자세로 머무는 환경": ((r"한자세|오래앉|오래서|서있|앉아있|기다리|같은자세", r"굳|움직|뻣뻣|일어나|바꾸|자세|자리"),
        "같은 자세를 얼마나 오래 유지하는지, 그 자리에서 주변에 방해가 되지 않게 움직일 공간이나 틈이 있는지 살펴보세요."),
    "동작 연습과 시선": ((r"시선|내려다|올려다|앞을보|바라보", r"동작|연습|공을|공이|배우|자세|움직"),
        "동작 중 어느 순간에 시선이 바뀌는지 짚어 보세요. 그때 손발의 움직임이 어떻게 달라지는지도 지도자와 확인해 보세요."),
    "옷과 이동 여건": ((r"옷|갈아입|환복|겉옷|복장", r"이동|땀|냉방|출근|퇴근|버스|지하철|날씨"),
        "활동 후 옷을 갈아입을 장소와 시간이 있는지, 이동 중 온도가 어떻게 달라지는지 확인해 보세요."),
    "수행 횟수 기준": ((r"횟수|세트|(?:[0-9]|한|두|세|네|다섯|여섯|일곱|여덟|아홉|열|몇)(?:번|개)", r"인정|끝까지|완료|세어|세는|넣어|빼야|포함|어디까지"),
        "시도한 횟수와 정해진 동작 범위까지 마친 횟수를 구분하세요. 어떤 기준으로 셀지 지도자와 먼저 확인해 보세요."),
    "시설 통제와 이용 범위": ((r"수리|공사|점검중|출입|통제|막아|폐쇄", r"구역|기구|시설|공원|운동장|길|코트|체육관|이용"),
        "현장 안내문을 살펴보고, 이용하려는 곳이 통제 범위에 포함되는지 관리 담당자에게 먼저 확인하세요."),
    "장비 선택과 맞춤": ((r"사이즈|크기|길이|규격|치수", r"맞|어떤|제키|골라|고르|선택"),
        "제품의 치수와 크기 선택 기준을 확인해 보세요. 직접 맞춰 볼 수 있는지, 어떤 부분을 조절할 수 있는지도 물어보세요."),
    "운동을 지속하기 어려운 이유": ((r"꾸준|중간에그만|포기|작심|미루|빼먹|끊겨", r"운동|활동|습관|계속|다시"),
        "이어가기 쉬웠던 날과 어려웠던 날에 어떤 차이가 있었나요? 그중 조정할 수 있는 한 가지를 짚어 보세요."),
    "연습 중 어려운 부분": ((r"연습|배우|동작|기술", r"어색|자꾸|잘안|요령|어떻게|신경|어렵|어려|문제"),
        "동작을 시작할 때와 이어 갈 때 중 어느 순간에 어려움을 느끼나요? 그 부분을 지도자와 함께 짚어 보세요."),
    "활동 전 준비": ((r"준비|챙기|가져가|준비물|필요한것", r"처음|무엇|뭐|어떤|어디|뭘"),
        "현장에서 제공되는 물품과 직접 준비할 물품을 나눠서 확인하세요. 미리 빌려야 하는 것이 있는지도 문의해 보세요."),
    "두 선택지 비교": ((r"고를지|나을지|할지|갈지|할까요,|볼까요,|나아요|어느쪽|바꿀지", r"아니면|혹은|대신|,|보다|나을|중에|어느"),
        "두 선택지를 놓고 가장 중요하게 여기는 조건이 무엇인지 짚어 보세요. 그 조건이 각각 어떻게 다른가요?"),
}

# When lexical cues are weak, an incidental day or place may be unrelated
# to the request. Offer the model neutral questions about the kind of help
# needed. These never supply an exercise, measurement, or observed result.
INTENT_CHECKS = {
    "동작의 원리나 기술": "잘될 때와 뜻대로 되지 않을 때, 어느 순간부터 움직임이 달라지나요? 그 차이를 지도자와 짚어 보세요.",
    "혼자 하기 전 배울 순서": "혼자 하기 전에 어떤 부분에서 도움이 필요한지, 먼저 익혀야 할 동작이 무엇인지 지도자와 확인하세요.",
    "도구의 특성이나 선택 기준": "도구가 몸을 받쳐 주는 정도와 움직일 때의 안정감이 제품마다 어떻게 다른지 확인해 보세요.",
    "수치나 단위의 의미": "표시된 값이 무엇을 기준으로 한 것인지 살펴보세요. 항목과 단위를 확인하고, 값이 전체를 뜻하는지 일부를 뜻하는지 구분해 보세요.",
    "외부 환경에 따른 판단": "활동하려는 장소와 시간에 해당하는 최신 환경 정보와 주의 사항을 확인하세요. 정보가 언제 갱신됐는지도 살펴보세요.",
    "운동의 구성이나 순서": "어떤 운동을 하시는지, 시작 전과 마친 뒤에는 각각 얼마나 시간을 낼 수 있는지 짚어 보세요.",
    "일상에서 필요한 능력": "평소 어떤 일을 할 때 어려움을 느끼시나요? 그중 가장 수월해졌으면 하는 동작을 구체적으로 떠올려 보세요.",
    "계속하기 어려운 사정": "이어가기 쉬웠던 때와 어려웠던 때는 무엇이 달랐나요? 지금 바꿀 수 있는 조건이 있는지 살펴보세요.",
    "정보의 출처나 신뢰성": "누가 언제 어떤 상황을 기준으로 한 설명인지 확인하고, 지금 상황에도 해당하는지 담당자에게 물어보세요.",
    "두 방법의 차이": "두 방법은 각각 무엇을 위한 것인지, 어떤 상황에서 쓰는지 지도자와 비교해 보세요.",
}

# Options that presuppose an object or a comparison need extra source cues.
INTENT_CUES = {
    "도구의 특성이나 선택 기준": r"도구|용품|장비|기구|제품|쿠션|두께|재질|매트|신발|운동화|보호대|손잡이",
    "수치나 단위의 의미": r"[0-9]|수치|숫자|표시|단위|무게|기록|값|측정|결과|점수",
    "외부 환경에 따른 판단": r"야외|실외|날씨|기온|습도|공기|먼지|기상|폭염|한파|바깥|조명|환경",
    "두 방법의 차이": r"차이|다른|달라|비교|어느|두가지|둘중|대신|보다|할지|나을|이랑",
}

# A label allowed in the model schema is not necessarily the point of
# the question. Require a cue for the actual content of broad templates.
CHECK_FOCUS = {
    "동작의 원리나 기술": r"요령|기술|자세|움직임|잘안|어색|어떻게연습|무엇이다를|뭐가다를",
    "혼자 하기 전 배울 순서": r"혼자|독학|스스로",
    "도구의 특성이나 선택 기준": r"안정감|받쳐|지지|쿠션|고르|고를|선택|재질|두께",
    "수치나 단위의 의미": r"단위|표시|수치|의미|무슨뜻|어떤뜻|어떻게읽",
    "외부 환경에 따른 판단": INTENT_CUES["외부 환경에 따른 판단"],
    "운동의 구성이나 순서": r"준비운동|정리운동|몸풀|마무리운동",
    "일상에서 필요한 능력": r"일상|수월|계단|집안일|힘들|어려",
    "계속하기 어려운 사정": r"지속|빠지|자꾸|꾸준|미루|이어가|계속하기",
    "정보의 출처나 신뢰성": r"믿|신뢰|출처|사실인가|확실한가",
    "두 방법의 차이": r"차이|다른|달라|비교|어느쪽|두가지|둘중|할지.*할지",
    "환경": CHECKS["환경"][0] + r"|어디로|어디서|언제가",
    "신청": r"신청|접수|정원|예약|등록|자리",
    "시간": r"여유|시간을?내|시간이(?:없|부족|남)|일정|점심|출근|퇴근|시간대",
    "강도": r"(?<![중저고])강도|강도를?조절|숨|심박|맥박|빠르|속도",
    "장소": r"이용|운영|개방|여나요|열어",
    "배우기": r"처음|사용법|배우|배워|익히",
    "참여": r"참여|참가|가입|같이|함께",
    "생활 리듬": r"바빠|바쁘|피곤|지쳐|시간을?내|여유|틈",
}


def suggested_check(source: str, key: str, evidence: str, questions: list[str]) -> str:
    focus = compact(questions[0]) if len(questions) == 1 else source
    if key in CONTEXT_CHECKS:
        sentence = CONTEXT_CHECKS[key][1]
        # A difficulty with something in the background (e.g. reading)
        # does not imply trouble performing an action named in the question.
        if key == "연습 중 어려운 부분" and len(questions) == 1:
            practice = re.search(r"연습하|연습할|연습해|어색|잘안|요령|어렵|어려|어디에신경|자세를?잡", focus)
            refers_back = re.fullmatch(r"(?:이럴때|그럴때)?어떻게(?:하면좋을|할|하나|하죠|해야할)까?요?\?", focus)
            if not (practice or refers_back):
                return ""
        return sentence
    if key in INTENT_CHECKS:
        return INTENT_CHECKS[key] if evidence and re.search(CHECK_FOCUS[key], focus) else ""
    cue, sentence = CHECKS[key]
    if key == "일상" or not re.search(CHECK_FOCUS.get(key, cue), focus):
        sentence = ""
    return follow_up(source, sentence)


def topics(source: str) -> list[str]:
    if re.search(r"인바디|체중|체지방|근육량|검사결과", source):
        return ["측정"]
    if re.search(r"시선이신경|주변시선|남의시선", source):
        return ["환경"]
    if re.search(r"기록|일지", source) and "시간" in source and re.search(r"기다|멈|신호|걸은시간|움직인시간", source):
        return ["활동 기록"]
    # Counted time and advice about taking a break are different questions.
    if source.count("?") == 1 and re.search(
            r"(?:운동|활동|걷기)(?:기록|일지)(?:에(?:도|는)?|은|는)?"
            r"(?:\d+(?:[.,]\d+)?(?:시간|분|초)(?:으로|로|을|를)?(?:썼어요|적었어요|기록했어요|입력했어요)[.。!])?"
            r"(?:쉬는|휴식)시간(?:도|을|까지)?포함(?:하나요|할까요|되나요|해야하나요|해야할까요|해요|돼요)\?", source):
        return ["활동 기록"]
    specific = [key for key, (patterns, _) in CONTEXT_CHECKS.items()
                if all(re.search(pattern, source) for pattern in patterns)]
    general = [key for key, (cue, _) in CHECKS.items() if re.search(cue, source)]
    if specific:
        return specific
    if "휴식" in general:
        return ["휴식"]
    if "신청" in general and re.search(r"예약|등록|신청|접수|빈자리", source):
        return general
    intents = [label for label in INTENT_CHECKS
               if label not in INTENT_CUES or re.search(INTENT_CUES[label], source)]
    return [*general, *intents]


def grounded_topic(text: str, topic: str) -> str:
    choices = topics(text)
    if topic in choices and topic != "일상":
        return topic
    return next((label for label in choices if label not in INTENT_CHECKS), "일상")


# Safe, non-prescriptive wording for gaps. Use a specific activity only when
# one unambiguous topic occurs in the note. Never move amounts between roles.
ACTIVITY = re.compile(
    r"실내자전거|자전거|덤벨|필라테스|요가|수영|등산|배드민턴|탁구|테니스|스트레칭|"
    r"근력운동|댄스|달리기|조깅|러닝|산책|걷기|걷고|걷는|걸어"
)


def topic_wording(source: str, key: str) -> tuple[str, str]:
    topics = {("걷기" if re.fullmatch(r"걷고|걷는|걸어", t) else t) for t in ACTIVITY.findall(source)}
    if len(topics) != 1 or PAST.search(source) or re.search(r"못해|안돼|싫|지난|예전|전에는|가족|친구|부모|남편|아내", source):
        return '', ''
    name = topics.pop().replace('실내자전거', '실내 자전거').replace('근력운동', '근력 운동')
    if key == '강도':
        return (f"{name} 강도는 무엇을 기준으로 정하면 좋을까요?",
                f"{name} 강도를 내게 맞게 조절하는 방법이 궁금하시군요.")
    if key == '시간':
        return (f"일정에 맞춰 {name} 시간을 어떻게 잡으면 좋을까요?",
                f"정해진 일정 안에서 {name} 시간을 내는 방법이 고민이시군요.")
    if key == '배우기' and re.search(r"처음|배워|배우", source):
        return (f"{name}에 익숙해지려면 어디서 도움을 받을 수 있을까요?",
                f"{name}에 익숙해지는 데 어떤 도움이 필요한지 살펴보면 좋겠습니다.")
    return '', ''


# Preserve the distinction between a request for help choosing something
# and a request to obtain it. Never derive eligibility from a topic.
def follow_up(source: str, default: str) -> str:
    if re.search(r"영상|사진|자료", source) and re.search(r"고를|고르|선택|뭘보면", source):
        if re.search(r"좌우|왼쪽|오른쪽|거울", source):
            return "화면 속 사람이 보는 방향과 내가 보는 방향이 같은지, 왼쪽과 오른쪽을 어떻게 표시하는지 먼저 살펴보세요."
        return "설명 속도와 화면 각도가 따라 하기에 편한지, 필요한 부분을 멈춰서 다시 볼 수 있는지 살펴보세요."
    if re.search(r"도구|장비|용품|기구", source) and re.search(r"여행|출장|휴대|가방|캐리어", source):
        return "짐에 넣을 수 있는 크기와 무게, 머무는 곳에서 쓸 수 있는 공간을 먼저 확인해 보세요."
    if re.search(r"뭐가달라|어떻게달라|무슨차이|어떤차이", source):
        return "두 상황에서 몸을 어떻게 움직이는지, 어디에 힘이 들어가는지 나눠서 비교해 보세요." if re.search(
            r"동작|운동|자세", source) else CHECKS["비교"][1]
    if re.search(r"어떻게연습|뭘연습|연습방법|무엇을연습", source):
        return "연습할 때 잘되는 순간과 어려운 순간을 떠올려 보세요. 두 상황에서 동작이 어떻게 달라지는지 지도자에게 물어보세요."
    return default
