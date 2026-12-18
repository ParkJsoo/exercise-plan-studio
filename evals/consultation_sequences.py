"""Offline recovery of preparation steps immediately before a verified request."""
import re

from backend.app.consultation_source import EXCLUDE
from backend.app.consultation_wording import UNSETTLED, compact
from evals import consultation_actions as actions, consultation_boundaries as boundaries
from evals import consultation_requests as requests
from evals.consultation_context import _veto
from evals.consultation_location import sentence_ranges
from evals.consultation_spans import _context


# A clause can end inside the model's option. Never split a list on a bare
# comma, nor treat -고 in a sequence of movements as a sentence boundary.
_BREAK = re.compile(r"[가-힣](?:있고|없고|됐고|예요|하며|으며)(?:[,，;；]\s*|\s+)")
_COORDINATE = re.compile(r"([가-힣])고(?:[,，;；]\s*|\s+)")
_REASON = re.compile(r"([가-힣]+(?:라|이고))(?:[,，;；]\s*|\s+)")
_MOVEMENT = re.compile(r"(?:숙|조|움직|붙|기울|높|줄|늘|벌|모)이고$")
_STEP_END = re.compile(r"[가-힣](?:아서|어서|여서|려서|워서|쳐서|겨서|해서|하며|으며|하여)$")
_CHAIN = re.compile(r"(?:[가-힣](?:고|다가|면서)|\s(?:다음|뒤에?|후에?|채로?))\s")
_PERFORM = re.compile(
    r"(?:\s때(?!문)|려면|면서|다가|순서|어디로|"
    r"는\s*(?:법|방법|요령|동작|연습|순간|시점)|[가-힣]고\s|[가-힣](?:어도|아도|해도)\s)"
)
_HISTORY = re.compile(
    r"(?:[았었]고|[았었]는데|다며|라며|때마다|그동안|아까|방금|지난|작년|예전|"
    r"먹어서|마셔서|놓쳐서|넘어져서|잃어서|부딪혀서|삐어서|접질|다치|다친|다쳤|"
    r"병력|감기|앓아서|허가|승인|진료|처치|주사|안내|교육|연락|설명|통보|"
    r"조언|지적|문자|티켓|신청서|쿠폰|이용권|주차권|알림|[가-힣]증을\s|"
    r"해\s*봐서|해\s*봤|배워서|끝나서|끝내서|마쳐서|하느라|못하|설쳐서|쉬어서|"
    r"밀려서|다녀서|생겨서|있어서|없어서|어려워서|무서워서|아파서|"
    r"알려|여쭤|부탁|싶어|질문|요청|면\s|때\s|;|；)"
)


def _argument(text):
    return any(actions._OBJECT.fullmatch(w) or (actions._MEANS.fullmatch(w) and w not in actions._ADVERBS)
               for w in text.split())


def _step(text):
    """Require an argument and connective in this step, not in an earlier fact."""
    words = text.split()
    if len(words) < 2 or not (_STEP_END.search(words[-1]) or _MOVEMENT.search(words[-1])):
        return False
    if (_HISTORY.search(text) or actions._BACKGROUND.search(text)
            or actions._ELAPSED.search(text) or EXCLUDE.search(compact(text))
            or requests.BACKGROUND.search(text) or boundaries._PROTECTED.search(text)):
        return False
    return _argument(text)


def _start(prefix, question):
    cuts = {0, len(prefix)}
    for pattern in (boundaries._BACKGROUND, actions._EXTRA_BREAK, _BREAK):
        cuts.update(match.end() for match in pattern.finditer(prefix))
    # A past predicate ending in -고 (e.g. 다쳤고, 쉬었고) closes a record.
    # Hangul syllables have 28 possible finals; 20 is the final ㅆ.
    for match in _COORDINATE.finditer(prefix):
        if (ord(match[1]) - ord("가")) % 28 == 20:
            cuts.add(match.end())
    # Do not cut '고개를 숙이고' like '입문반이고', or detach '발판에 올라'.
    for match in _REASON.finditer(prefix):
        if not (match[1].endswith(("올라", "따라", "골라")) or _MOVEMENT.search(match[1])):
            cuts.add(match.end())
    right = len(prefix)
    for left in sorted(cuts - {right}, reverse=True):
        part = prefix[left:right].rstrip(" \t,，")
        if not _step(part):
            break
        right = left
    # A lone causal connective is not enough. Look for the execution of a
    # movement after it, or an earlier preparation in the same phrase.
    if not (_CHAIN.search(prefix[right:]) or _PERFORM.search(question)):
        return len(prefix)
    return right


def _restore(memo, note):
    if not note:
        return note
    start = len(note["before"])
    question = note["question"]
    end = start + len(question)
    origin = next(a for a, b in sentence_ranges(memo) if a <= start < end <= b)
    prefix = memo[origin:start]
    if (not prefix or boundaries._SHIFT.search(question) or actions._SWITCH.search(question)
            or requests.SPEAKER.match(question) or boundaries._OTHER.match(question)):
        return note
    if (requests.SPEAKER.search(prefix) or boundaries._OTHER.search(prefix)
            or requests.QUOTED.search(prefix) or actions._ELAPSED.search(prefix)
            or boundaries._CORRECTION.search(prefix) or UNSETTLED.search(compact(prefix))):
        return note
    edge = origin + _start(prefix, question)
    if edge == start or not _context(memo, edge, end) or _veto(memo, edge, end):
        return note
    return {"before": memo[:edge], "question": memo[edge:end], "after": memo[end:]}


def locate(cases, baseline, alternatives, reviews):
    """Restore only contiguous source text. Keep all abstentions and question ends."""
    notes, status = actions.locate(cases, baseline, alternatives, reviews)
    for key, note in notes.items():
        restored = _restore(cases[key]["memo"], note)
        if restored != note:
            notes[key] = restored
            status[key] = "sequence"
    return notes, status
