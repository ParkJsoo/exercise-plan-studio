"""Offline recovery of Korean action phrases detached from a verified question."""
import re

from backend.app.consultation_source import EXCLUDE
from backend.app.consultation_wording import UNSETTLED, compact
from evals import consultation_boundaries as boundaries, consultation_requests as requests
from evals.consultation_context import _veto
from evals.consultation_location import sentence_ranges
from evals.consultation_spans import _context


# Case particles can be informative even when the predicate was not in the
# previous experiment's method vocabulary. Match complete tokens only.
_OBJECT = re.compile(r"\S+[을를]")
_MEANS = re.compile(r"\S+로(?:만|도)?")
_ADVERBS = {"바로", "따로", "주로", "실제로", "거꾸로", "처음으로", "원래대로", "일부러", "새로"}
_CONNECTIVE = re.compile(r"[가-힣](?:해서|하여|하며|어서|아서|여서|려서|쳐서|워서|져서)$")
# A bare comma may belong to a list of objects or tools.
_EXTRA_BREAK = re.compile(
    r"[가-힣](?:인데요|은데요|한데요|고요|거든|니까요|지만요|이라|라서요|어요|아요|네요|"
    r"습니다|입니다|해서요|하여|하며|려서|쳐서|워서)(?:[,，;；]\s*|\s+)"
)
# A reason can take a direct object too. Do not lift past events, a change
# of subject or a new request into a description of how to perform a move.
_BACKGROUND = re.compile(
    r"시작해서|못해서|실패|취소|중단|포기|등록|신청|예약|구입|구매|분실|부상|다쳐|"
    r"부족|불편|걱정|추천|권유|결정|변경|종료|완료|참가|참여|선택|졸업|"
    r"주문|결제|수강|가입|대여|신고|문의|상담|준비해서|반대해서|이사해서|고장|"
    r"기록|측정|입력|수정|잘못|기재|검사|시술|입원|퇴원|제한|금지|통증|골절|손상|"
    r"했|됐|셨|지\s*않|때문|[다라냐]고\s|기로\s|자꾸|이미|아까|방금|최근|"
    r"(?:^|\s)(?:못|안|막|처음|새로|늘|매번|요즘|평소에?)\s"
)
_ELAPSED = re.compile(r"(?:년|달|개월|일|주|시간|분|초|번|며칠|얼마|조금|오래)\s*전(?:에|부터|쯤)?(?:\s|$)")
_SWITCH = re.compile(
    r"^(?:다음|이번엔|앞으로|그러면|그래서|다른|혹시|그런데|그럼|지금부터|그때|"
    r"그다음|나중|내년|주말|오후|저녁|이후|새로|그동안|이제부터)"
)


def _action(part):
    words = part.split()
    if len(words) < 2 or not _CONNECTIVE.search(words[-1]):
        return False
    if (_BACKGROUND.search(part) or _ELAPSED.search(part) or EXCLUDE.search(compact(part))
            or UNSETTLED.search(compact(part)) or requests.BACKGROUND.search(part)
            or requests.SPEAKER.search(part) or boundaries._OTHER.search(part)
            or boundaries._CORRECTION.search(part) or boundaries._PROTECTED.search(part)
            or requests.QUOTED.search(part)):
        return False
    arguments = words[:-1]
    instrument = any(_MEANS.fullmatch(w) and w not in _ADVERBS for w in arguments)
    obj = any(_OBJECT.fullmatch(w) for w in arguments)
    # An object alone does not distinguish, for example, eating something
    # from an exercise method before a general -어서 clause.
    if words[-1].endswith(("해서", "하여", "하며")):
        return obj or instrument
    return obj and instrument


def _linked_start(prefix):
    """Walk backwards over adjacent actions, stopping at the first circumstance."""
    cuts = {0, len(prefix)}
    for pattern in (boundaries._BACKGROUND, _EXTRA_BREAK):
        cuts.update(m.end() for m in pattern.finditer(prefix))
    right = len(prefix)
    for left in sorted(cuts - {right}, reverse=True):
        part = prefix[left:right].rstrip(" \t,，;；")
        if not _action(part):
            break
        right = left
    return right


def _restore(memo, note):
    if not note:
        return note
    start = len(note["before"])
    question = note["question"]
    end = start + len(question)
    # The topic particle in '저는' can signal a new speaker, whereas the
    # attributive ending of '착지하는 법' continues the same request.
    if (_SWITCH.search(question) or requests.SPEAKER.match(question)
            or (boundaries._SHIFT.search(question) and not re.match(r"\S+하는\s", question))):
        return note
    origin = next(a for a, b in sentence_ranges(memo) if a <= start < end <= b)
    edge = origin + _linked_start(memo[origin:start])
    if (edge == start or end - edge > 140 or not _context(memo, edge, end)
            or _veto(memo, edge, end)):
        return note
    # A preceding clause can still govern an adjacent action chain.
    earlier = memo[origin:edge]
    if UNSETTLED.search(compact(earlier)) or boundaries._CORRECTION.search(earlier):
        return note
    if ((requests.SPEAKER.search(earlier) or boundaries._OTHER.search(earlier) or _ELAPSED.search(earlier)
         or requests.QUOTED.search(earlier)) and not boundaries._CURRENT.match(memo[edge:start])):
        return note
    return {"before": memo[:edge], "question": memo[edge:end], "after": memo[end:]}


def locate(cases, baseline, alternatives, reviews):
    """Only extend the left edge. Preserve abstentions and verified source offsets."""
    ordered, status = boundaries.locate(cases, baseline, alternatives, reviews)
    for key, note in ordered.items():
        linked = _restore(cases[key]["memo"], note)
        if linked != note:
            ordered[key] = linked
            status[key] = "linked"
    return ordered, status
