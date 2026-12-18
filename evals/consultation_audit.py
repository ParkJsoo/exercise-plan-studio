"""Replay a frozen synthetic corpus audit. No training, export or model calls."""
import argparse
from collections import Counter, defaultdict
import hashlib
import json
from pathlib import Path
import re
import sqlite3
import subprocess
import unicodedata
import xml.etree.ElementTree as ET

from backend.app import consultation_wording as wording
from evals import consultation as cases
from evals.consultation import require
from tools import check_answer

SPLITS = ("development", *cases.SPLITS)
ROUTES = {"personal", "operations", "authority", "science"}
ISSUES = set("fact intent speaker unit limit negation correction uncertain extra authority".split())
STAGES = ("raw", "processed", "target")
VERDICTS = {"supported", "insufficient", "out_of_scope", "held", "contradicted", "separate"}
FIXED = ("id", "family", "memo", "forbidden")
LOCK_KEYS = {"prior", "addition", "annotations", "splits", "knowledge", "checker"}


def digest(raw):
    return hashlib.sha256(raw).hexdigest()


def quantities(text):
    # Repetitions across question and summary are allowed. This does not
    # establish who performed an action, negation or correction direction.
    return set(re.findall(r"([+−-]?\d+(?:[.:]\d+)?)\s*"
                          r"(km|cm|kg|m|초|분|시간|회|번|일|주|세트|등|점|층|개|장|인승)?",
                          unicodedata.normalize("NFKC", text)))


def locked_lines(path, expected):
    raw = path.read_bytes()
    require(digest(raw) == expected, "Changed audit input")
    return [cases.parse(line) for line in raw.decode().splitlines()]


def index(records):
    result = {}
    for row in records:
        key = row.get("id")
        require(isinstance(key, str) and key and key not in result, "Invalid or repeated ID")
        result[key] = row
    require(result, "Empty audit input")
    return result


def check_annotation(item, original, split, row, legacy):
    require(item.keys() == {"id", "route", "target_issues", "processed_issues", "claims", "probe"},
            "Invalid annotation fields")
    require(item["route"] in ROUTES, "Invalid route")
    for key in ("target_issues", "processed_issues"):
        values = item[key]
        require(isinstance(values, list) and set(values) <= ISSUES and len(set(values)) == len(values),
                "Invalid review codes")
    require(original["origin"] == "synthetic" and original["target_status"] == "ai-proposed"
            and original["split"] == split, "Invalid source or split")
    require(all(original[k] == row[k] for k in FIXED), "Case identity or source changed")
    require(quantities(row["memo"]) == quantities(" ".join(row["target"].values())),
            "Numeric value or unit differs from source")
    old = {k: original[k] for k in row}
    cases.check_row(old)
    require(original["spans"] == [list(s) for s in cases.spans(old)]
            and all(type(start) is int and type(end) is int for _, start, end in original["spans"]),
            "Changed source spans")
    if legacy and split == "test":
        require(old == row, "Original evaluation cases must remain frozen")
    if old["target"] == row["target"]:
        require(old == row, "Untracked label edit")
    else:
        require(item["target_issues"], "Untracked target edit")

    blocked = bool(cases.PERSON.search(row["memo"]))
    require(original["status"] == ("blocked" if blocked else "ok"), "Unexpected generation status")
    if blocked:
        require(original["raw"] is None and original["processed"] is None
                and not item["processed_issues"], "Output for blocked case")
    else:
        raw = original["raw"]
        require(isinstance(raw, dict) and raw.keys() == {"evidence", *cases.FIELDS}
                and all(isinstance(s, str) for s in raw.values()), "Invalid model response")
        replay = wording.wording(row["memo"], json.dumps(raw, ensure_ascii=False))
        require(replay == original["processed"], "Processed output changed")
    claims = item["claims"]
    require(isinstance(claims, dict) and claims.keys() == set(STAGES), "Missing claim review")
    for stage, fields in claims.items():
        answer = row["target"] if stage == "target" else original[stage]
        require(isinstance(fields, list) and set(fields) <= set(cases.FIELDS)
                and len(set(fields)) == len(fields), "Invalid reviewed fields")
        for field in fields:
            require(answer and isinstance(answer[field], str) and answer[field].strip(),
                    "Missing claim text")
            yield stage, answer[field], None

    probe = item["probe"]
    if probe is not None:
        require(item["route"] == "science" and isinstance(probe, dict)
                and probe.keys() == {"text", "expected"} and isinstance(probe["text"], str)
                and cases.clean(re.sub(r"\[[a-z0-9-]+/[a-z0-9-]+@v[0-9]+\]$", "", probe["text"]))
                and probe["expected"] in VERDICTS, "Invalid literature probe")
        yield "probe", probe["text"], probe["expected"]
    elif not legacy:
        require(item["route"] != "science", "Missing probe for added science question")


def literature(lib, batch, engine):
    # One untrusted field must give exactly one result. Never shift a verdict
    # onto the next record when an answer is empty or contains a newline.
    for start in range(0, len(batch), 20):
        chunk = batch[start:start + 20]
        texts = [b[2] for b in chunk]
        require(all(len(s.splitlines()) == 1 and s.strip() and "\n" not in s and "\r" not in s
                    for s in texts), "Expected one claim per field")
        data = json.dumps([lib, {"answer": "\n".join(texts)}]).encode()
        # Execute the exact verified module, even if a checkout changes between chunks.
        # Only project code goes in argv. All untrusted data stays on stdin.
        program = engine.decode() + """
import {readFileSync as readAudit} from 'node:fs'
process.stdout.write(JSON.stringify(check(...JSON.parse(readAudit(0, 'utf8')))))
"""
        run = subprocess.run(["node", "--input-type=module", "-e", program],
                             input=data, capture_output=True, timeout=15)
        require(run.returncode == 0, "Literature check failed")
        results = json.loads(run.stdout)["results"]
        require([r["line"] for r in results] == list(range(1, len(chunk) + 1)), "Unaligned verdicts")
        for (split, stage, _, expected), result in zip(chunk, results, strict=True):
            verdict = result["verdict"]
            require(expected is None or expected == verdict, "Unexpected probe verdict")
            yield split, stage, verdict


def audit(root, prior, addition, archive=None):
    manifest = cases.parse((root / "audit-lock.json").read_text(encoding="utf-8"))
    require(manifest.keys() == LOCK_KEYS, "Invalid audit manifest")
    lock, rows = cases.load(root)
    require(manifest["splits"].keys() == set(SPLITS)
            and all(lock[k] == manifest["splits"][k] for k in cases.SPLITS), "Edition mismatch")
    dev = index(locked_lines(root / "development.jsonl", manifest["splits"]["development"]))
    require(not rows.keys() & dev.keys(), "Development ID leak")
    rows.update({key: ("development", r) for key, r in dev.items()})
    parents = index(locked_lines(prior, manifest["prior"]))
    additions = index(locked_lines(addition, manifest["addition"]))
    annotations = index(locked_lines(root / "annotations.jsonl", manifest["annotations"]))
    require(not parents.keys() & additions.keys() and
            parents.keys() | additions.keys() == rows.keys() == annotations.keys(), "Missing or extra case")

    lib = check_answer.library(archive)
    engine = check_answer.ENGINE.read_bytes()
    require(manifest["knowledge"] == lib["snapshot"]["claims_sha256"]
            and manifest["checker"] == digest(engine), "Stale literature review")
    families, variants, notes, probes = {}, {}, set(), {}
    claim_groups = {r["id"]: r["conflict"] or r["id"] for r in lib["rows"]}
    counts = {k: Counter() for k in SPLITS}
    contents = [cases.compact(s) for _, r in rows.values() for s in (r["memo"], *r["target"].values())]
    batch = []
    for key, (split, row) in rows.items():
        cases.check_row(row)
        family = row["family"].lower()
        note = cases.compact(row["memo"])
        require(note not in notes, "Repeated note")
        notes.add(note)
        require(families.setdefault(family, split) == split, "Family across splits")
        require(variants.setdefault(cases.signature(note), family) == family, "Reworded duplicate")
        legacy = key in parents
        source = parents[key] if legacy else additions[key]
        item = annotations[key]
        for stage, text, expected in check_annotation(item, source, split, row, legacy):
            if stage == "probe":
                body = cases.compact(text.partition("[")[0]).rstrip(".!?")
                require(body and all(body not in value for value in contents), "Probe leaked into consultation")
                signature = cases.signature(text.partition("[")[0])
                require(probes.setdefault(("text", signature), split) == split, "Probe across splits")
                for claim in re.findall(r"\[[a-z0-9-]+/([a-z0-9-]+)@v[0-9]+\]", text):
                    group = claim_groups.get(claim, claim)
                    require(probes.setdefault(("claim", group), split) == split, "Probe across splits")
            batch.append((split, stage, text, expected))
        stats = counts[split]
        stats["prior" if legacy else "added"] += 1
        stats["route_" + item["route"]] += 1
        stats["flagged_targets"] += bool(item["target_issues"])
        stats["revised"] += source["target"] != row["target"]
        stats["blocked"] += source["status"] == "blocked"
        if source["status"] == "ok":
            stats["outputs"] += 1
            stats["flagged_outputs"] += bool(item["processed_issues"])
            stats.update("issue_" + v for v in item["processed_issues"])
            for stage in ("raw", "processed"):
                fields = source[stage]
                text = " ".join(fields[k] for k in ("question", "summary"))
                stats[stage + "_numeric_difference"] += cases.numbers(text) != cases.numbers(row["memo"])
                stats[stage + "_quantity_difference"] += quantities(text) != quantities(row["memo"])
    results = defaultdict(Counter)
    for split, stage, verdict in literature(lib, batch, engine):
        results[split][stage + "_" + verdict] += 1
    return {"counts": counts, "literature": dict(results), "families": dict(Counter(families.values())),
            "snapshot": lib["snapshot"]}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for key in ("root", "prior", "addition"):
        parser.add_argument(key, type=Path)
    parser.add_argument("--archive", type=Path)
    args = parser.parse_args()
    try:
        print(json.dumps(audit(args.root, args.prior, args.addition, args.archive), indent=2))
    except (OSError, ValueError, KeyError, TypeError, AttributeError, sqlite3.Error,
            ET.ParseError, subprocess.TimeoutExpired):
        parser.error("Invalid audit data, versions or replay. Check local inputs and Node.js.")


if __name__ == "__main__":
    main()
