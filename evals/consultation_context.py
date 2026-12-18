"""Offline source-ordered review of a single question and its surrounding notes."""
from collections import Counter
import re

from evals import consultation_candidates as combo, consultation_requests as requests
from evals.consultation import require, spans
from evals.consultation_location import sentence_ranges
from evals.consultation_spans import _context


# The end of a clause can look like a live question until the reporting
# predicate in the same sentence is read. Do not infer a speaker from a name.
_REPORTED = re.compile(
    r"(?:냐|달라|자)고\s*(?:질문|문의|요청|물어|묻|여쭤|부탁)"
    r"(?:함|하심|했어요|했습니다|했음|하셨어요|하셨습니다|받음|받았어요|드렸어요|봄|봤어요)?[.。]?$"
)
_INTRO = re.compile(r"(?:묻|물었|물어보|물어봤|궁금해하|질문하|문의하)는데요?[,，]?\s*$")
_SELF = re.compile(r"^전\s|(?:^|\s)(?:저는|제가|나는|내가|제\s*(?:질문은|경우는))\s")
_DEPENDENT = re.compile(r"(?:궁금(?:해서|하여|해|한데)|(?:싶|싶었)어서|문의하(?:고|려고))[,，]?$")
_PAST = re.compile(
    r"^(?:(?:이미|전에|그때|당시|직접|한번|한 번)\s*)*"
    r"(?:(?:상담|문의|질문|설명|답변)(?:을|를)?\s*(?:받았|받음|드렸|했|마쳤)|"
    r"물어봤|여쭤봤|알아봤|해결했|답을\s*들었)"
)
_PAST_TIME = re.compile(r"(?:어제|지난번|저번|예전|그때|당시|이전|^전에)")
_CURRENT_TIME = re.compile(r"지금|현재|이번에")
_REQUEST_END = re.compile(r"(?:문의|요청|부탁|질문|궁금)(?:함|합니다|드림|드립니다|해요)?[.。?？]?$")


def _veto(memo, start, end):
    question = memo[start:end]
    if _REPORTED.search(question):
        return "reported"
    # Only extend the scope to clauses in the same sentence. An explicit
    # switch back to the member can start a new question.
    for a, b in sentence_ranges(memo):
        if a <= start < end <= b:
            prefix = memo[a:start]
            speakers = list(requests.SPEAKER.finditer(prefix))
            if speakers and _INTRO.search(prefix):
                # A time adverb alone does not switch the speaker back.
                if not _SELF.search(prefix, speakers[-1].start()) and not _SELF.search(question):
                    return "reported"
            if _DEPENDENT.search(question):
                tail = memo[end:b].lstrip(" \t,，")
                # A call can itself be the current consultation.
                if _PAST.match(tail) or (tail.startswith("전화했") and _PAST_TIME.search(memo[a:end])
                                         and not _CURRENT_TIME.search(memo[a:end])):
                    return "past"
            break
    # Two complete request predicates can share a single numbered option.
    # Do not split ordinary lists or decimal/grouping separators.
    parts = [part.strip() for part in re.split(r"(?<!\d)[,，;；]|[,，;；](?!\d)", question)]
    complete = False
    for part in parts:
        if requests._role(part) == "request":
            if complete:
                return "multiple"
            # "오전인지, 오후인지 문의" shares one predicate.
            complete = bool(_REQUEST_END.search(part))
    return None


def _position(memo, pair):
    # Recover the original offset from BOTH fields of the verified earlier
    # experiment. Never guess which occurrence of repeated text was chosen.
    matches = [(a, b) for a, b in combo.candidates(memo)
               if memo[a:b] == pair["question"] and _context(memo, a, b) == pair["summary"]]
    require(matches, "Extraction does not match source candidates")
    return matches[0] if len(matches) == 1 else None


def locate(cases, baseline, alternatives, reviews):
    """Return before/question/after in source order, including exact whitespace.

    The two context fields belong on opposite sides of the question. They
    must not be read as a single statement or assigned to the same person.
    """
    pairs, status = requests.locate(cases, baseline, alternatives, reviews)
    ordered = {}
    for key, pair in pairs.items():
        ordered[key] = {}
        if not pair:
            continue
        memo = cases[key]["memo"]
        position = _position(memo, pair)
        if position is None:
            status[key] = "ambiguous"
            continue
        start, end = position
        veto = _veto(memo, start, end)
        if veto:
            status[key] = veto
            continue
        ordered[key] = {"before": memo[:start], "question": memo[start:end], "after": memo[end:]}
    return ordered, status


def score(cases, outputs):
    """Check exact intent offsets and intact fact spans, not semantic attribution."""
    require(cases and cases.keys() == outputs.keys(), "Incorrect evaluation set")
    counts = Counter()
    for key, case in cases.items():
        labels = spans(case)
        intents = [(a, b) for tag, a, b in labels if tag == "intent"]
        require(len(intents) == 1, "Expected a single question")
        a, b = intents[0]
        memo = case["memo"]
        counts["n"] += 1
        counts["middle"] += bool(memo[:a].strip() and memo[b:].strip())
        note = outputs[key]
        if note == {}:
            counts["empty"] += 1
            continue
        require(isinstance(note, dict) and note.keys() == {"before", "question", "after"}
                and all(isinstance(x, str) for x in note.values()), "Invalid context fields")
        before, question, after = note["before"], note["question"], note["after"]
        start, end = len(before), len(before) + len(question)
        require(before + question + after == memo and (start, end) in combo.candidates(memo)
                and 2 <= len(question) <= 140 and 1 <= len(_context(memo, start, end)) <= 138,
                "Invalid source partition")
        counts["exact"] += (a, b) == (start, end)
        counts["separated"] += bool(before.strip() and after.strip())
        counts["fact_overlap"] += any(tag != "intent" and i < end and j > start for tag, i, j in labels)
    return dict(counts)
