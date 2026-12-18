"""Offline refinement of the left edge of a verified Korean consultation request."""
from collections import Counter
import re

from evals import consultation_candidates as combo, consultation_clauses as clauses
from evals import consultation_context as context, consultation_requests as requests
from evals.consultation import require, spans
from evals.consultation_location import sentence_ranges
from evals.consultation_spans import _context


# Independent circumstances, including inflections not recognised by the
# initial question locator. Keep punctuation attached to the circumstance.
_BACKGROUND = re.compile(
    r"(?:[가-힣](?:워서|려서|쳐서|겨서|여서|아서|어서|져서|돼서|라서|해서|니까|는데요|"
    r"하니|지만|는데|은데|인데|한데|픈데|운데|든데|던데|거든요)|"
    r"바빠서|아파서|달라서|돼서|서툴러서|다\s*보니|[아어해써]\s*보니|더니|[가-힣]대서|"
    r"없으니|있으니|어려우니|할\s*수가?\s*없어|때문에|[가-힣]야\s*해서|기로\s*해서|"
    r"김에|중이라|편이라|초보라|근무라|처음이라|"
    r"했고|였고|었고|았고|뒀고|바꿨고|고쳤고|정정(?:합니다|함|했는데|(?=[,，;；]))|"
    r"바로잡았고|건\s*아니고|건데)"
    r"(?:[,，;；]\s*|\s+)"
)
# The same connective can introduce the method, quantity or sequence being
# asked about. A suffix alone (especially -아서/-어서) is not a reason.
_METHOD = re.compile(
    r"(?:^|\s)(?:앉아서|서서|누워서|엎드려서|걸어서|뛰어서|몰아서|나눠서|나누어서|쪼개서|"
    r"번갈아서|이어서|연달아서|모아서|합쳐서|섞어서|묶어서|맞춰서|맞추어서|"
    r"짚어서|잡아서|기대서|맞대서|덧대서|굽혀서|올려서|내려서|늘려서|줄여서|바꿔서|"
    r"돌려서|벌려서|숙여서|기울여서|올라서|들어서|접어서|펴서|붙여서|뻗어서|"
    r"당겨서|겹쳐서|끼워서|받쳐서|넘겨서|세워서|밀어서|꺾어서|감아서|풀어서|"
    r"비교해서|이용해서|사용해서|활용해서|포함해서|제외해서|대신해서|"
    r"연결해서|결합해서|조합해서|조절해서|분리해서|교차해서|"
    r"지지해서|교대해서|병행해서|회전해서|"
    r"착용해서|의지해서|고정해서|분할해서|반복해서|시작해서|정정해서)$"
)
_ACTION = re.compile(r"[을를]\s+(?:\S+\s+){0,2}\S*(?:겨서|쳐서|워서|려서|여서|어서|아서)$")
_SHIFT = re.compile(
    r"^(?:저는|제가|나는|내가|전|제\s*경우|지금|오늘|이제|이번|내일|대신|반면)|"
    r"^(?:[가-힣]+)(?:은|는)\s"
)
_OTHER = re.compile(
    r"(?:어머니|아버지|형|누나|오빠|짝|일행|동반자)[은는이가도]|"
    r"어제|그때|지난|예전|작년|저번|이전|당시|과거|^전에|옛날"
)
_CURRENT = re.compile(r"^(?:저는|제가|나는|내가|지금|오늘|이제|이번)")
_SHORTHAND = re.compile(r"(?:문의|요청|부탁|질문|희망|궁금)(?:함|하심|드림)?[.。]?$")
_CONDITION = re.compile(
    r"(?:라면|다면|으면|하려면|일\s*때|할\s*때|는\s*경우|조건으로|하는\s*날|"
    r"에만|때만|경우에만|대신|중에서|비교|보다\s|(?:^|\s)만약)"
)
_CORRECTION = re.compile(r"정정|바로잡|(?:아니라|아니고|말고)|[,，]\s*(?:아니|아차|아\s*참)")
_PROTECTED = re.compile(r"궁금|문의|질문|알고\s*싶|여쭤|여쭙|[?？]|[“”「」]")
_REQUEST = re.compile(r"^(?:되나요|될까요|괜찮|해도|가능|좋을까요|될지|하면|해야\s*하나요)")
_EXPERIENCE = re.compile(r"(?:다\s*보니|[아어해써]\s*보니|더니|김에)[,，;；]?\s*$")


def _method(text):
    if text.endswith("시작해서"):
        # Starting an activity recently is background. A sequence with
        # a stated starting point is part of the requested procedure.
        return bool(re.search(
            r"(?:부터|에서|시에|분에|시\s*반에|\d(?:시|분|초|회|kg|km|단계)(?:으)?로)\s*시작해서$",
            text, re.I))
    if text.endswith("들어서"):
        # '팔을 들어서' describes a method, '힘이 들어서' a circumstance.
        return bool(re.search(r"[을를]\s+(?:\S+\s+){0,2}들어서$", text))
    return bool(_METHOD.search(text))


def _breaks(text):
    """Yield source-relative starts following complete background clauses."""
    left = 0
    for match in _BACKGROUND.finditer(text):
        end = match.end()
        part = text[left:end].rstrip(" \t,，;；")
        if (_method(part) or _ACTION.search(part) or _PROTECTED.search(part) or clauses.WH.search(part)
                or part.endswith("가운데")):
            break
        yield end
        left = end


def _edge(memo, start, end):
    """Change only the start within the sentence selected by the model."""
    question = memo[start:end]
    origin = next(a for a, b in sentence_ranges(memo) if a <= start < end <= b)
    prefix = memo[origin:start].rstrip(" \t,，;；")
    if _method(prefix):
        # An earlier split may have detached an essential method. Restore
        # only as far as the last independent circumstance, never a speaker.
        cut = max(_breaks(memo[origin:start]), default=0)
        modifier = memo[origin + cut:start]
        if (requests.SPEAKER.search(modifier) or _PROTECTED.search(modifier)
                or _CORRECTION.search(modifier) or _OTHER.search(modifier) or _SHIFT.search(question)):
            return start
        return origin + cut

    for cut in reversed(list(_breaks(question))):
        part, tail = question[:cut], question[cut:]
        if not tail or requests._role(tail) not in ("request", "possible"):
            continue
        if _REQUEST.match(tail):
            continue
        if (_SHORTHAND.search(tail) and not _CURRENT.match(tail)
                and (_OTHER.search(part) or requests.SPEAKER.search(part))):
            continue
        if _CONDITION.search(part) and not (_EXPERIENCE.search(part) or _CONDITION.search(tail)):
            continue
        if _CORRECTION.search(tail) or re.match(r"(?:아니(?:라|고)?|말고|정정)", tail):
            continue
        return start + cut
    return start


def _change(memo, start, end):
    edge = _edge(memo, start, end)
    if edge == start or not (2 <= end - edge <= 140 and 1 <= len(_context(memo, edge, end)) <= 138):
        return None
    if context._veto(memo, edge, end):
        return None
    return {"before": memo[:edge], "question": memo[edge:end], "after": memo[end:]}


def locate(cases, baseline, alternatives, reviews):
    """Retain original source order, including whitespace and both correction values."""
    alternatives = list(alternatives)
    ordered, status = context.locate(cases, baseline, alternatives, reviews)
    attempted = {r["id"] for r in alternatives}
    for key, note in ordered.items():
        memo = cases[key]["memo"]
        if note:
            start = len(note["before"])
            end = start + len(note["question"])
        elif status[key] == "no_pair" and key not in attempted:
            # A single positive model choice may have covered the entire
            # note. Require a clear request and an independent background.
            options = clauses.candidates(memo)
            if len(options) != 1:
                continue
            start, end = options[0]
            if (requests._role(memo[start:end]) != "request"
                    or context._veto(memo, start, end) or requests.QUOTED.search(memo)):
                continue
        else:
            continue
        change = _change(memo, start, end)
        if change:
            ordered[key] = change
            status[key] = "restored" if len(change["before"]) < start else "separated"
    return ordered, status


def score(cases, outputs):
    """Measure background overlap and omitted required quotes at their source offsets."""
    require(cases and cases.keys() == outputs.keys(), "Incorrect evaluation set")
    counts = Counter()
    for key, case in cases.items():
        labels = spans(case)
        intents = [(a, b) for t, a, b in labels if t == "intent"]
        require(len(intents) == 1, "Expected one question")
        a, b = intents[0]
        memo = case["memo"]
        required = case.get("required", [])
        require(isinstance(required, list), "Expected a list of required quotes")
        positions = []
        for quote in required:
            require(isinstance(quote, str) and quote.strip() and memo[a:b].count(quote) == 1,
                    "Missing or ambiguous required quote")
            i = memo.index(quote, a, b)
            positions.append((i, i + len(quote)))
        counts["n"] += 1
        counts["required"] += bool(positions)
        note = outputs[key]
        if note == {}:
            counts["empty"] += 1
            counts["required_empty"] += bool(positions)
            continue
        require(isinstance(note, dict) and note.keys() == {"before", "question", "after"}
                and all(isinstance(x, str) for x in note.values()), "Invalid context fields")
        before, question, after = note["before"], note["question"], note["after"]
        start, end = len(before), len(before) + len(question)
        options = combo.candidates(memo)
        require(before + question + after == memo and 2 <= len(question) <= 140
                and 1 <= len(_context(memo, start, end)) <= 138
                and ((start, end) in options or any(
                    right == end and _change(memo, left, right) == note for left, right in options)),
                "Invalid source partition")
        counts["exact"] += (a, b) == (start, end)
        counts["background"] += any(t != "intent" and i < end and j > start for t, i, j in labels)
        counts["truncated"] += start > a or end < b
        counts["required_lost"] += any(i < start or j > end for i, j in positions)
    return dict(counts)
