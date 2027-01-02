"""Closed, release-pinned evidence for a single Korean 270S report.

The digest pins the *reviewed sentence/source/scope pairs*, including exclusions
and application policy. No run-time document ingestion or user-defined query.
"""
from collections import Counter
from dataclasses import dataclass
from datetime import date, datetime
from decimal import Decimal, ROUND_HALF_UP
from hashlib import sha256
from math import log
from pathlib import Path
import re
from typing import Literal
from zoneinfo import ZoneInfo

from pydantic import Field, field_validator, model_validator

from .body_contract import Identity, Strict
from .intent import loads

CATALOG = Path(__file__).resolve().parents[2] / "shared/claims.json"
PIN = "0bb0a5bb44a96b107dd0a4226e3735d8a2c41272993fb09468b5832c01eefed4"
Question = Literal["ratio", "skeletalMuscle", "visceral", "conversion", "swimming"]
Metric = Literal["weight", "fatMass", "fatPercent", "skeletalMuscle"]


class Claim(Strict):
    id: str
    supports: str
    sentence: str
    source: str
    version: str
    url: str
    location: str
    scope: str
    exclude: str


class Policy(Strict):
    title: str
    query: str
    needs: list[str]
    facts: list[Metric]
    calculation: Literal["none", "percent"]
    limit: str


class Catalog(Strict):
    edition: str
    review: Literal["internal-source-check"]
    reviewer: str
    rights: Literal["original-summary-and-link-only"]
    audience: Literal["ko-270s-self-19-64"]
    questions: dict[Question, Policy]
    claims: list[Claim]


class Ticket(Identity):
    edition: str
    digest: str


class Fact(Strict):
    metric: Metric
    value: str = Field(pattern=r"^[0-9]{1,3}(\.[0-9]{1,3})?$")
    unit: Literal["kg", "%"]
    checked: bool

    @model_validator(mode="after")
    def usable(self):
        percent = self.metric == "fatPercent"
        if not self.checked or self.unit != ("%" if percent else "kg"):
            raise ValueError("unconfirmed")
        if Decimal(self.value) <= 0 or (percent and Decimal(self.value) > 100):
            raise ValueError("value")
        return self


class RequestData(Strict):
    identity: Ticket
    question: Question
    audience: Literal["ko-270s-self-19-64"]
    measuredOn: str = Field(pattern=r"^[0-9]{4}-[0-9]{2}-[0-9]{2}$")
    facts: list[Fact] = Field(max_length=3)

    @field_validator("measuredOn")
    @classmethod
    def not_future(cls, value):
        if date.fromisoformat(value) > datetime.now(ZoneInfo("Asia/Seoul")).date():
            raise ValueError("date")
        return value


class Hit(Strict):
    id: str
    score: float = Field(gt=0)


class Proposal(Strict):
    claims: list[str] = Field(max_length=3)
    facts: Literal["ratioFields", "skeletalMuscle", "none"]
    calculation: Literal["percent", "none"]


class Reply(Strict):
    identity: Ticket
    question: Question
    measuredOn: str
    ranking: list[Hit]
    status: Literal["supported", "outside", "missing", "conflict", "abstained", "rejected"]
    citations: list[Claim]
    facts: list[Fact]
    formula: str | None


def tokens(text: str, words=False):
    terms = re.findall(r"[가-힣a-z0-9]+", text.lower())
    return terms if words else [word[i:i+2] for word in terms for i in range(len(word)-1)]


@dataclass(frozen=True)
class Index:
    catalog: Catalog
    counts: dict[str, Counter]
    idf: dict[str, float]
    mean: float
    words: bool

    def search(self, question: Question) -> list[Hit]:
        terms = sorted(set(tokens(self.catalog.questions[question].query, self.words)))
        hits = []
        for key, freq in self.counts.items():
            norm = 1.2 * (0.25 + 0.75 * freq.total() / self.mean)
            score = sum(self.idf[t] * freq[t] * 2.2 / (freq[t] + norm) for t in terms if freq[t])
            if score > 0:
                hits.append(Hit(id=key, score=round(score, 6)))
        return sorted(hits, key=lambda h: (-h.score, h.id))[:3]


def reindex(*, words=False) -> Index:
    data = CATALOG.read_bytes()
    if sha256(data).hexdigest() != PIN:
        raise ValueError("unreviewed release")
    catalog = Catalog.model_validate(loads(data))
    counts = {}
    df = Counter()
    for claim in catalog.claims:
        if claim.id in counts or not all(field.strip() for _, field in claim):
            raise ValueError("duplicate or incomplete claim")
        counts[claim.id] = Counter(tokens(claim.sentence + " " + claim.scope, words))
        df.update(counts[claim.id].keys())
    n = len(counts)
    idf = {t: log(1 + (n - f + 0.5) / (f + 0.5)) for t, f in df.items()}
    return Index(catalog, counts, idf, sum(c.total() for c in counts.values()) / n, words)


# Publish only a complete snapshot on process start. A failed rebuild must
# leave the report reader and fixed explanations available.
try:
    INDEX = reindex()
except (OSError, ValueError):
    INDEX = None


def current():
    try:
        return INDEX is not None and sha256(CATALOG.read_bytes()).hexdigest() == PIN
    except OSError:
        return False


def calculate(facts: list[Fact]) -> str:
    """Use one decimal for derived percentages and preserve legacy printed precision."""
    weight, mass, *printed = [Decimal(f.value) for f in facts]
    if mass >= weight:
        raise ValueError("conflict")
    precision = Decimal("0.1")
    if printed:
        precision = printed[0]
        dw, dm, dp = [Decimal(1).scaleb(v.as_tuple().exponent) / 2 for v in (weight, mass, precision)]
        if ((mass-dm)*100 > (weight+dw)*(precision+dp)
                or (mass+dm)*100 < (weight-dw)*(precision-dp)):
            raise ValueError("conflict")
    result = (mass*100 / weight).quantize(precision, rounding=ROUND_HALF_UP)
    if not 0 < result < 100:
        raise ValueError("precision")
    sign = "=" if result*weight == mass*100 else "≈"
    return f"{facts[1].value} ÷ {facts[0].value} × 100 {sign} {result}%"


def validate_request(data: RequestData) -> str | None:
    policy = INDEX.catalog.questions[data.question]
    fields = [f.metric for f in data.facts]
    if data.question == "ratio" and fields == ["weight", "fatMass"]:
        return calculate(data.facts)
    if fields != policy.facts:
        raise ValueError("require exactly the confirmed fields in canonical order")
    return calculate(data.facts) if policy.calculation == "percent" else None


def coverage(policy: Policy, catalog: Catalog, candidates: list[Claim]):
    if not policy.needs:
        return "outside"
    # Two different assertions for the same required role block that role,
    # even when only one ranks in the top three.
    if any(sum(c.supports == role for c in catalog.claims) > 1 for role in policy.needs):
        return "conflict"
    if not set(policy.needs).issubset(c.supports for c in candidates):
        return "missing"
    return "supported"


def assemble(data: RequestData, hits: list[Hit], proposal: Proposal) -> Reply:
    catalog = INDEX.catalog
    if data.identity.digest != PIN or data.identity.edition != catalog.edition:
        raise ValueError("stale")
    formula = validate_request(data)
    policy = catalog.questions[data.question]
    by_id = {c.id: c for c in catalog.claims}
    candidates = [by_id[h.id] for h in hits]
    status = coverage(policy, catalog, candidates)
    chosen = {c.supports: c for c in candidates if c.id in proposal.claims}
    expected = {"ratio": "ratioFields", "skeletalMuscle": "skeletalMuscle"}.get(data.question, "none")
    if status == "supported":
        if not proposal.claims:
            status = "abstained"
        elif (len(chosen) != len(proposal.claims) or set(chosen) != set(policy.needs)
              or proposal.facts != expected or proposal.calculation != policy.calculation):
            status = "rejected"
    ok = status == "supported"
    return Reply(identity=data.identity, measuredOn=data.measuredOn, question=data.question,
                 ranking=hits, status=status, citations=[chosen[n] for n in policy.needs] if ok else [],
                 facts=data.facts if ok else [], formula=formula if ok else None)
