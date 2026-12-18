"""Offline evaluation of verbatim context and question extraction on synthetic notes."""
from collections import Counter
import hashlib
import re

from evals.consultation import parse, require, spans
from evals.consultation_audit import quantities


def extract(raw):
    """Ignore the empty template wrapper only. Never accept a partial object."""
    try:
        result = parse(raw.removeprefix("<think>\n\n</think>\n\n"))
    except (ValueError, RecursionError):
        return {}
    if result.keys() != {"question", "summary"} or not all(isinstance(v, str) for v in result.values()):
        return {}
    return result


def reconstruct(memo, proposal):
    """Research only. An exact suffix can still be the wrong semantic boundary."""
    question = proposal.get("question", "")
    if (not question or len(question) > 140 or question != question.strip()
            or not question.endswith("?") or memo.count("?") != 1 or not memo.endswith(question)
            or len(question) >= len(memo) or not memo[-len(question)-1].isspace()
            or any(end in question for end in ("요.", "다.", "죠."))):
        return {}
    context = memo[:-len(question)].rstrip()
    if not context or len(context) > 138:
        return {}
    return {"question": question, "summary": context}


def predictions(cases, records):
    """Require exactly one result per source, including failures (empty raw)."""
    raw, guarded = {}, {}
    for record in records:
        key = record["id"]
        require(key in cases and key not in raw, "Unexpected or duplicate case")
        memo = cases[key]["memo"]
        require(hashlib.sha256(memo.encode()).hexdigest() == record["sha256"], "Different source")
        require(isinstance(record["raw"], str), "Expected a string")
        raw[key] = extract(record["raw"])
        guarded[key] = reconstruct(memo, raw[key])
    require(cases and cases.keys() == raw.keys(), "Missing predictions")
    return raw, guarded


def score(cases, outputs):
    """Count exact matches, not perceived meaning, fluency or clinical accuracy."""
    require(cases and cases.keys() == outputs.keys(), "Incorrect evaluation set")
    counts = Counter()
    for key, case in cases.items():
        labels = spans(case)
        intents = [(a, b) for t, a, b in labels if t == "intent"]
        require(len(intents) == 1, "Expected a single intent")
        start, end = intents[0]
        memo = case["memo"]
        # Retain notes with a fact after the question in the denominator.
        # The suffix-only reconstruction cannot recover this ordering.
        expected = " ".join(filter(None, [memo[:start].rstrip(), memo[end:].lstrip()]))
        require(expected, "Missing context")
        counts["non_final"] += end < len(memo.rstrip())
        q, context = (outputs[key].get(field, "") for field in ("question", "summary"))
        require(isinstance(q, str) and isinstance(context, str), "Invalid fields")
        if context != expected and context.startswith("“") and context.endswith("”"):
            context = context[1:-1]
        question_ok = q == memo[start:end]
        context_ok = context == expected
        counts["n"] += 1
        counts["both"] += question_ok and context_ok
        counts["question"] += question_ok
        counts["context"] += context_ok
        counts["empty"] += not (q and context)
        counts["quantity_diff"] += quantities(memo) != quantities(q + " " + context)
        limits = Counter(memo[a:b] for t, a, b in labels if t in ("restriction", "held"))
        if limits:
            counts["limits"] += 1
            counts["limits_missing_quote"] += not context_ok and any(
                len(re.findall(r"(?<!\S)" + re.escape(quote) + r"(?!\S)", context)) < count
                for quote, count in limits.items()
            )
    return dict(counts)
