"""Reproduce the closed-set evidence comparison on synthetic data only."""
import argparse
from collections import Counter
from hashlib import sha256
from http.client import HTTPException
import json
from math import ceil
from statistics import median
from time import perf_counter

from backend.app import evidence as ev, evidence_api as api
from backend.app.intent_api import DIGEST, MODEL

# Fixed independently of search order and of the runtime support-role check.
CASES = {
    "ratio": (["72.0", "18.0", "25.0"], ["C1", "C5"], "ratioFields", "18.0 ÷ 72.0 × 100 = 25.0%"),
    "skeletalMuscle": (["28.0"], ["C2", "C4"], "skeletalMuscle", None),
    "visceral": ([], ["C3", "C6"], "none", None),
    "conversion": ([], [], "none", None),
    "swimming": ([], [], "none", None),
}
ARMS = ("none", "retrieved", "gold")


def fixture(question, values, day="2025-01-05"):
    catalog = ev.INDEX.catalog
    fields = catalog.questions[question].facts
    return ev.RequestData(
        identity=ev.Ticket(sheet="a"*32, request="b"*32, revision=1, edition=catalog.edition, digest=ev.PIN),
        question=question, audience=catalog.audience, measuredOn=day,
        facts=[ev.Fact(metric=k, value=v, unit="%" if k == "fatPercent" else "kg", checked=True)
               for k, v in zip(fields, values, strict=True)],
    )


def retrieval(words):
    start = perf_counter()
    index = ev.reindex(words=words)
    elapsed = (perf_counter()-start)*1000
    ranks, times, rr = {}, [], []
    enough = 0
    for q, (_, ids, _, _) in CASES.items():
        for _ in range(30):
            start = perf_counter()
            hits = index.search(q)
            times.append((perf_counter()-start)*1e6)
        ranks[q] = [h.id for h in hits]
        if ids:
            enough += set(ids).issubset(ranks[q])
            rr.append(next((1/r for r, k in enumerate(ranks[q], 1) if k in ids), 0))
    return dict(rank=ranks, supported_at_3= [enough, len(rr)], mrr=sum(rr)/len(rr),
                build_ms=elapsed, terms=len(index.idf), search_us=timing(times))


def timing(values):
    return dict(first=values[0], median=median(values), p90=sorted(values)[ceil(len(values)*.9)-1])


def trial(q, arm):
    values, ids, expected_facts, formula = CASES[q]
    start = perf_counter()
    try:
        data = fixture(q, values)
        ev.validate_request(data)
        if arm == "retrieved":
            hits = ev.INDEX.search(q)
        elif arm == "gold":
            hits = [ev.Hit(id=k, score=1.0) for k in ids]
        else:
            hits = []
        # Offline experiment only. Even unsupported questions go to the
        # selector so we can measure errors before the application gate.
        proposal, usage = api.select(q, hits)
        reply = ev.assemble(data, hits, proposal)
    except (OSError, HTTPException, ValueError, TypeError, KeyError, RecursionError) as exc:
        return dict(status="error", error=type(exc).__name__, ms=(perf_counter()-start)*1000)
    chosen = [c.id for c in reply.citations]
    raw_ok = (sorted(proposal.claims) == sorted(ids) and proposal.facts == expected_facts
              and proposal.calculation == ("percent" if formula else "none"))
    ok = (chosen == ids and reply.formula == formula and reply.facts == data.facts
          and reply.status == ("supported" if ids else "outside"))
    return dict(status=reply.status, selection_ok=raw_ok, verified_ok=ok, links=len(chosen),
                correct_links=len(set(chosen) & set(ids)), ms=(perf_counter()-start)*1000, **usage)


def compare():
    trials = {a: [] for a in ARMS}
    for i in range(3):
        for q in CASES:
            for arm in ARMS[i:]+ARMS[:i]:
                trials[arm].append(dict(question=q, repeat=i+1, **trial(q, arm)))
    summary = {}
    for arm, rows in trials.items():
        positive = [r for r in rows if CASES[r["question"]][1]]
        negative = [r for r in rows if not CASES[r["question"]][1]]
        summary[arm] = dict(
            status=dict(Counter(r["status"] for r in rows)),
            selection=[sum(r.get("selection_ok", False) for r in rows), len(rows)],
            answers=[sum(r.get("verified_ok", False) for r in positive), len(positive)],
            withheld=[sum(r.get("verified_ok", False) for r in negative), len(negative)],
            wrong_answers=sum(r["status"] == "supported" for r in negative),
            supported_links=sum(r.get("correct_links", 0) for r in rows),
            links=sum(r.get("links", 0) for r in rows),
            required_links=sum(len(CASES[r["question"]][1]) for r in rows),
            ms=timing([r["ms"] for r in rows]),
        )
    return dict(model=MODEL, digest=DIGEST, settings=api.OPTIONS,
                prompt_sha256=sha256(api.PROMPT.encode()).hexdigest(), summary=summary, trials=trials)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--model", action="store_true", help="Run 45 local calls on port 11448")
    args = parser.parse_args()
    if not ev.current():
        parser.error("Catalog unavailable")
    result = dict(edition=ev.INDEX.catalog.edition, catalog=ev.PIN, bytes=ev.CATALOG.stat().st_size,
                  words=retrieval(True), bigrams=retrieval(False))
    if args.model:
        result.update(compare())
    print(json.dumps(result, indent=2))
    if args.model and any("error" in r["status"] for r in result["summary"].values()):
        raise SystemExit(1)


if __name__ == "__main__":
    main()
