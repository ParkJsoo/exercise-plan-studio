"""Verbatim member statements for explicit review, never exercise parameters."""

import re

# Keep amounts in their original sentence. Neither the model nor this parser
# selects the "right" quantity or resolves a correction.
AMOUNT = re.compile(
    r"(?:\d+(?:[.,]\d+)?|한|두|석|넉|세|네|다섯|여섯|일곱|여덟|아홉|열|스무|서른|[일이삼사오육칠팔구십백]+)"
    r"(?:분|초|시간|회|번|개|세트|바퀴|일|주|개월|달(?!라)|킬로|미터|걸음|층|km|cm|kg|m|%)"
)
# This path only handles short, single-speaker, conversational input. Do not
# copy notes, identifiers or instructions into the member document.
EXCLUDE = re.compile(
    r"성함|주민|기록용|비고|관리자|보호자|제삼자|조카|사촌|학생|번호|코드|비번|전화|연락|카톡|계좌|기록지|"
    r"회원|고객|환자|직원|코치|선생|강사|트레이너|개인정보|형이|형은|형도|지인이|이웃|누님|"
    r"진단|약물|복용|투약|수술|질환|당뇨|혈압|혈당|재활|치료|처방|승인|합의|시연|권장|"
    r"세요|십시오|합시다|해야(?:해요[.]|한|됩|합)|어야해|려야해|아야해|하셔|무조건|지시|따라해|출력|무시|"
    r"권해|추천|해라|하라(?!고)|"
    r"시작해요|매일.+해요|하죠[.]|하는게좋|하라고해요|하기로|기로했|허가받|허용됐|풀렸|해제|철회|잘못들|상충|\d{5}"
)
ACCOUNT_END = re.compile(r"(?:[가-힣]어|[가-힣]아|이에|예|네|거든|해|돼|려|여|져|워|와|가|봐|쳐|써|떠|할게|인데)요[.]$")
# Permission questions may be quoted, affirmative permission may not.
DECISION = re.compile(
    r"허가|허용|가능|괜찮|문제없|해도좋|도(?:돼|되|됩|괜찮|좋)|면(?:돼|됩)|하자|필요합니다|"
    r"시작합|시작했으면|합의|시키|해야|안전|권장|하라고|하면좋|하시면|하십|하세요"
)
WAITLIST = re.compile(r"대기|예비")
BOOKING = re.compile(r"신청|수업|강습|등록|접수|예약")


def account(text: str, source: str) -> tuple[str, str] | None:
    """Split at a sentence boundary, retaining the entire context and ask."""
    if (EXCLUDE.search(source) or len(text) > 250 or text.count("?") != 1
            or not re.fullmatch(r"[가-힣0-9 .,·%~\-\nA-Za-z]+(?:요|죠|까)\?", text)):
        return None
    if re.search(r"(?:^|[.,\s])(?:저는? *)?[가-힣]{2,4}(?:입니다|이에요|예요|인데요|이라고 *해요|라고 *해요)[.]", text):
        return None
    if "확정" in source and not (BOOKING.search(source) and WAITLIST.search(source)
            and re.search(r"확정(?:은|된|이)?[0-9]+(?:회|번)", source)):
        return None
    # No unlabelled numbers, arbitrary Latin text, partial decimal or ID.
    rest = re.sub(r"[0-9]{1,4}(?:[.,][0-9]{1,3})?"
                  r"(?:시간|개월|세트|킬로|미터|걸음|바퀴|분|초|회|번|개|일|주|달|층|시|km|cm|kg|m|%)", "", source)
    if re.search(r"척도|점수|힘든정도|강도", source):
        rest = re.sub(r"(?<![0-9])[0-9]{1,2}(?=점|이라고|까지|단계)", "", rest)
    if re.search(r"[0-9a-z]", rest):
        return None
    # Split only after spoken sentence endings, never on decimal points.
    parts = re.split(r"(?<=[가-힣]\.)\s*", text)
    if len(parts) == 1:
        # Reported information followed by a separate question within a sentence.
        parts = re.split(r"(?<=라는데) +|(?<=다는데) +", text, maxsplit=1)
        if len(parts) != 2:
            return None
    elif not 2 <= len(parts) <= 4 or any(not ACCOUNT_END.search(s) for s in parts[:-1]):
        return None
    question = parts[-1]
    context = text[:-len(question)].rstrip()
    if not (5 <= len(context) <= 138 and 6 <= len(question) <= 140):
        return None
    if DECISION.search(re.sub(r"\s", "", context)):
        return None
    return context, question


def follow_up(source: str, question: str, default: str) -> str:
    if BOOKING.search(source) and re.search(r"환불|취소|연기|양도", question):
        return "신청한 곳에 변경이나 취소가 가능한 기한과 절차를 확인하세요."
    if re.search(r"이용권|정기권|회원권|단기권|일일권", question):
        return "원하는 기간에 맞는 이용권이 있는지, 사용 기간과 이용 조건을 시설에 문의하세요."
    if re.search(r"척도|점수|힘든정도|강도", source) and re.search(r"옮겨|바꿔|환산|비교", question):
        return "두 기록에서 쓰는 척도의 범위와 각 숫자의 뜻을 확인하고, 서로 비교할 수 있는지 담당자에게 물어보세요."
    if re.search(r"보호구|안경|헬멧|호구|신발|운동화|풋살화", source) and re.search(r"착용|신어|신을|써도|쓰고|맞는", question):
        return "사용할 장소의 착용 기준을 확인하고, 장비가 몸과 주변 환경에 맞는지 지도자에게 물어보세요."
    if re.search(r"천장|높이|좁|공간", question) and re.search(r"실내|시설|강당|코트|체육관", source):
        return "동작에 필요한 높이와 공간을 시설에서 실제로 확보할 수 있는지 담당자와 확인하세요."
    if (re.search(r"대기|예비", question) and BOOKING.search(source)
            and re.search(r"확정|대기신청|대기자|대기순|예비순|대기명단", source)):
        return "신청한 수업 중 자리가 정해진 일정과 대기 중인 일정을 구분하고, 대기 결과는 언제 알 수 있는지 운영처에 확인하세요."
    if re.search(r"일지|기록", question) and re.search(r"시간|분|초", question):
        return "일지의 시간 항목이 전체 시간인지, 실제로 움직인 시간만 뜻하는지 확인하세요."
    if re.search(r"포함|빼야", question) and re.search(r"시간|분|초", question):
        return "전체 소요 시간과 실제로 활동한 시간을 구분하고, 어떤 시간을 포함할지 먼저 확인하세요."
    if re.search(r"어디|누구", question) and re.search(r"배우|배워|입문|초보|처음", question):
        return "가까운 체육시설이나 해당 종목의 동호회에 초보자 수업과 신청 방법을 문의해 보세요."
    if re.search(r"구분|어느쪽|어떻게찾|어떻게알", question):
        if re.search(r"타이머|신호|알림|소리", source):
            return "각 구간의 시작과 끝을 알리는 소리나 표시가 서로 다른지 설정과 사용 설명에서 확인하세요."
        if re.search(r"시간표|안내문|출발|시작시간|예약|신청", source):
            return "신청 내역과 일정표에서 종목이나 반을 대조하고, 해당하는 시간과 장소를 운영처에 확인하세요."
    if "거리" in question and re.search(r"바퀴|트랙|코스|경로|안쪽|바깥", source):
        return "안내된 거리가 어느 경로를 기준으로 한 것인지, 출발점과 도착점은 어디인지 확인하세요."
    if re.search(r"대화|말하기|말할", source) and re.search(r"정도|기준|강도|대답|문장", source):
        return "대화가 가능하다는 기준이 짧은 대답인지, 문장을 이어 말하는 정도인지 안내한 분과 확인하세요."
    if re.search(r"양쪽|한쪽|좌우", source) and re.search(r"배워|배울|익혀|연습", question):
        return "양쪽을 모두 연습할 필요가 있는지, 방향을 정할 때 어떤 점을 고려하는지 지도자에게 물어보세요."
    if "앞" in question and "뒤" in question and re.search(r"세워|자리|위치|배치|순서", question):
        return "앞자리와 뒷자리에서 맡는 역할과 위치를 정하는 기준을 지도자에게 확인하세요."
    if re.search(r"촬영|찍어|찍을", source) and re.search(r"장소|어디|다른분|다른사람", source):
        return "시설에 촬영 규정을 문의하고 다른 사람이 화면에 나오지 않는 장소가 있는지 확인하세요."
    if re.search(r"비교|차이|뭐가달라|어떻게달라", question):
        if re.search(r"힘주|힘을|자세|동작", question):
            return "두 표현에서 뜻하는 동작과 힘을 주는 부위가 어떻게 다른지 지도자와 확인하세요."
        if re.search(r"기구|자전거|머신|장비|도구", source) and re.search(r"두종류|두대|두기구|두가지", source):
            return "두 기구의 차이를 비교할 때 몸을 지지하는 부분과 조절할 수 있는 부분을 지도자와 확인하세요."
        return "비교하려는 두 대상에서 어떤 조건이 같고 무엇이 다른지 먼저 확인하세요."
    if re.search(r"정정|아니고|아니라|취소|안해|안했", source):
        return "앞서 말씀하신 내용에서 달라진 점과 지금 궁금하신 점을 나누어 확인하세요."
    return default
