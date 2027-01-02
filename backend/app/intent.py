"""Validate local question suggestions. Only labels and verbatim spans may leave this module."""

from __future__ import annotations

import json
from pathlib import Path
import re
import unicodedata
from typing import Literal, get_args

from pydantic import Field

from .body_contract import Identity, Strict, Unconfirmed

RULES = json.loads((Path(__file__).resolve().parents[2] / "shared/intent.json").read_text())
ANCHORS = RULES["anchors"]
QUESTIONS = {"ratio", "weight", "height", "skeletalMuscle", "visceral", "fatPercent", "fatMass"}


class Turn(Identity):
    utterance: str = Field(pattern=r"^[0-9a-f]{32}$")
    version: str


class Input(Strict):
    identity: Turn
    text: str = Field(min_length=1, max_length=300)


Stance = Literal["self", "other", "negated", "withdraw", "uncertain"]
Followup = Literal["confirm", "question", "report", "clarify"]


class Item(Strict):
    quote: str = Field(min_length=1, max_length=300)
    intent: str = Field(json_schema_extra={"enum": list(ANCHORS)})
    stance: Stance


class Suggestion(Strict):
    items: list[Item] = Field(max_length=12)
    followup: Followup


class Reply(Strict):
    identity: Turn
    confirmed: Unconfirmed
    result: Suggestion | Literal["urgent", "hold", "check"]


def loads(raw: str | bytes):
    def unique(pairs):
        obj = dict(pairs)
        if len(obj) != len(pairs):
            raise ValueError("duplicate")
        return obj

    return json.loads(raw, object_pairs_hook=unique)


def compact(text: str) -> str:
    return re.sub(
        r"[\s\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]", "", unicodedata.normalize("NFKC", text)
    )


def screen(text: str) -> Literal["urgent", "hold", "check"] | None:
    # Exclude only entire, narrowly matched clauses. A second acute symptom
    # must win even when another clause is a denial or about a relative.
    parts = re.split(r"[.!?。,;]+", compact(text))
    rest = [
        part
        for part in parts
        if not (re.fullmatch(RULES["denial"], part) or re.fullmatch(RULES["history"], part))
    ]
    current = [part for part in rest if not re.fullmatch(RULES["prior"], part)]
    if re.search(RULES["urgent"], "".join(current)) or (
        re.search(RULES["recurrence"], "".join(current))
        and (len(current) != len(rest) or any(re.fullmatch(RULES["history"], part) for part in parts))
    ):
        return "urgent"
    if len(current) != len(rest):
        return "hold"
    for level in ("hold", "check"):
        if re.search(RULES[level], "".join(current)):
            return level
    return "check" if len(rest) != len(parts) else None


def schema_for(choices: dict) -> dict:
    # One decision per span. A generative list could repeat a span or invent a key.
    decision = {"type": "string", "enum": [*get_args(Stance), "skip"]}
    fields = dict.fromkeys(choices, decision)
    fields["followup"] = {"type": "string", "enum": list(get_args(Followup))}
    return {"type": "object", "properties": fields, "required": list(fields), "additionalProperties": False}


def options(text: str) -> dict[str, tuple[str, str]]:
    """Offer span IDs, not open-ended quotes or values. Include competing readings."""
    choices = {}
    for clause in re.split(RULES["clauses"], text):
        clause = clause.strip()
        if not clause:
            continue
        clean = compact(clause)
        correction = re.search(ANCHORS["reportEdit"], clean)
        goal = any(re.search(ANCHORS[k], clean) for k in ("build", "maintain", "thigh", "manage"))
        asking = re.search(r"[?]|궁금|알고|뜻|무슨|왜|알려|설명|어떻게", clean)
        for key, pattern in ANCHORS.items():
            if key in QUESTIONS and (correction or goal) and not asking:
                continue
            if key == "minutes":
                if re.search(RULES["range"], clean):
                    continue
                spans = re.findall(r"(?<![0-9])(?<![0-9][.,])[1-9][0-9]{0,2} *분", clause)
            elif key == "days":
                spans = re.findall(
                    r"(?<![가-힣0-9])[월화수목금토일](?:요일)?(?: *(?:[·,/]|과|와|및) *[월화수목금토일](?:요일)?)*"
                    r"(?=에|엔|은|는|만|도|[^가-힣]|$)",
                    clause,
                )
                # A bare '수' in '들 수 있는' is not a weekday.
                spans = [span for span in spans if len(span) > 1]
            else:
                spans = [clause] if re.search(pattern, clean) else []
            for span in spans:
                if len(choices) >= 24:
                    raise ValueError("too many choices")
                choices[f"{key}_{len(choices)}"] = key, span
    return choices


def resolve(raw: str, choices: dict[str, tuple[str, str]]) -> Suggestion:
    selected = loads(raw)
    if not isinstance(selected, dict) or set(selected) != {*choices, "followup"}:
        raise ValueError("unexpected or omitted span")
    items = [
        Item(intent=key, stance=selected[ref], quote=quote)
        for ref, (key, quote) in choices.items()
        if selected[ref] != "skip"
    ]
    return Suggestion(items=items, followup=selected["followup"])


def validate(text: str, proposal: Suggestion) -> Suggestion:
    seen = set()
    for item in proposal.items:
        key, quote = item.intent, item.quote
        start = text.find(quote)
        if (
            key not in ANCHORS
            or start < 0
            or text.find(quote, start + 1) >= 0
            or (key, quote) in seen
            or not re.search(ANCHORS[key], compact(quote))
        ):
            raise ValueError("ungrounded")
        seen.add((key, quote))
        if key in ("minutes", "days"):
            before = unicodedata.normalize("NFKC", text[:start])
            if re.search(RULES["partial"] if key == "minutes" else r"[0-9]$", before):
                raise ValueError("partial quantity")
    # The model may suggest a clarification, never waive one required by the text.
    keys = {item.intent for item in proposal.items}
    clean = compact(text)
    if "reportEdit" in keys or any(
        re.search(ANCHORS["reportEdit"], compact(part)) for part in re.split(RULES["clauses"], text)
    ):
        proposal.followup = "report"
    elif (
        not keys
        or any(item.stance != "self" for item in proposal.items)
        or len(keys) != len(proposal.items)
        or {"exercise", "only"} <= keys
        or len(keys & {"gym", "outside", "home", "apartment"}) > 1
        or re.search(RULES["ambiguous"], clean)
        or re.search(RULES["range"], clean)
    ):
        proposal.followup = "clarify"
    elif proposal.followup == "question" and keys.intersection(QUESTIONS | {"only"}):
        proposal.followup = "confirm"
    elif proposal.followup == "confirm" and not keys.intersection(QUESTIONS | {"only"}):
        proposal.followup = "question"
    return proposal
