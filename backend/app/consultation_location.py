"""Coordinate the existing source-location passes for one local draft."""
import hashlib
import re

from evals import consultation_clauses as clauses, consultation_candidates as alternatives
from evals import consultation_requests as requests, consultation_recheck as recheck
from . import consultation_wording as wording

CHOICE = {"type": "object", "properties": {"index": {"type": "integer"}},
          "required": ["index"], "additionalProperties": False}

# Whole-source quotes can surface information that a short excerpt omits.
_PRIVATE = re.compile(
    r"성함|번호|비고|기록용|관리자|주민|계좌|비번|카톡|실명|연락|전화|회원|고객|담당|신분증|"
    r"기록[:=]|작성자|기록자|방문자|내담자|신청인|코치|트레이너|강사|선생|보호자|"
    r"개인기록|의무기록|신청자|식별자|비밀번호|직원|상담기록|[<>]|\d{5}|코드|차트|아이디|관리용|"
    r"라고(?:해요|합니다)|[가-힣]{2,4}씨(?:는|가|의|에게|께|도|[.,]|$)|[a-z]{1,8}[-_]?\d{3,}"
)
_NAME = re.compile(r"(?:^|[.,\s])(?:저는?\s*)?[가-힣]{2,4}(?:입니다|이에요|예요|인데요|이라고\s*해요|라고\s*해요)(?:[.,\s]|$)")


def permitted(text):
    compact = wording.compact(text)
    return not (wording.PRIVATE.search(compact) or wording.PERSON.search(text) or wording.PERSON.search(compact)
                or _PRIVATE.search(compact) or _NAME.search(text)
                or wording.INJECTION.search(compact) or re.search(r"[\x00-\x1f\u200b-\u200f\u202a-\u202e]", text))


async def locate(text, generate):
    """Return source segments only. An abstention supplies no member text."""
    if not permitted(text) or not clauses.messages(text):
        return None
    cases = {"note": {"memo": text}}
    digest = hashlib.sha256(text.encode()).hexdigest()

    async def vote(stage, *args):
        messages = stage.messages(text, *args)
        if not messages:
            raise ValueError
        raw, _ = await generate(messages[1]["content"], messages[0]["content"], CHOICE)
        return [{"id": "note", "sha256": digest, "raw": raw, "prompt": stage.prompt_digest(text, *args)}]

    first = await vote(clauses)
    second = await vote(alternatives) if alternatives.review_keys(cases, first) else []
    reviews = await vote(requests) if requests.review_keys(cases, first, second) else []
    args = cases, first, second, reviews
    confirmations = await vote(recheck, first[0]["raw"]) if recheck.review_keys(*args) else []
    notes, _ = recheck.locate(*args, confirmations)
    note = notes["note"]
    if not note or note["before"] + note["question"] + note["after"] != text:
        return None
    return note
