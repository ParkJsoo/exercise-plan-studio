"""Compile the reviewed exercise literature snapshot into a research-only SQLite file."""

import argparse
from collections import defaultdict
from contextlib import closing
import hashlib
import json
import math
import os
from pathlib import Path
import sqlite3
import tempfile
import xml.etree.ElementTree as ET

from tools import evidence
from tools.evidence import matches, plain, require

DATA = evidence.ROOT.parent / "knowledge" / "v1.json"
SNAPSHOT_SHA256 = "32603e6b90bad134d7a7d37e77d4e091523c030e6af7f8f00c7c9635e0ddd690"
DOMAINS = ("activity", "resistance", "consultation")
SCOPES = "source domain age_min age_max location population setting period exclusion".split()
FIELDS = "id scope location intervention comparator outcome result ko en grade conflict".split()
SOURCES = "id title author year version url doi pmcid kind material rights sha256".split()
RESULTS = {"benefit", "possible-benefit", "no-clear-difference", "insufficient", "ranking",
           "guidance", "practice", "consider", "conditional", "unresolved"}
# A typed quantity is meaningful only in its original context. In particular,
# a study effect measured in min/week is not a target for the week.
QUANTITIES = {
    "aerobic-moderate": ("min/week", {"range", "above"}),
    "aerobic-vigorous": ("min/week", {"range"}),
    "mixed-aerobic": ("moderate-min/vigorous-min", {"ratio"}),
    "same-muscle-rest": ("rest-days", {"at-least"}),
    "higher-load": ("%1RM", {"at-least"}),
    "moderate-load": ("%1RM", {"range"}),
    "higher-volume": ("sets/muscle/week", {"at-least"}),
    "higher-frequency": (("sessions/week", "days/week"), {"at-least"}),
    "power-volume": ("reps*sets", {"at-most", "below"}),
    "all-contact-types": ("min/week", {"mean-difference"}),
    "single-contact-up-to-30-min": ("min/week", {"mean-difference"}),
    "weekly-strength": ("days/week", {"at-least"}),
    "set-repetitions": ("reps/set", {"range"}),
}


def token(value):
    return matches("[a-z][a-z0-9-]*", value)


def number(value):
    return type(value) in (int, float) and abs(value) < 2**53 and math.isfinite(value)


def measurement(c):
    q = c["measure"]
    expected = QUANTITIES.get(c["outcome"]) or QUANTITIES.get(c["intervention"])
    if c["result"] == "ranking":
        expected = None
    if not expected:
        require(q is None, "Unexpected measurement")
        return (None,) * 6
    require(isinstance(q, dict) and plain(q.get("operator")), "Missing measurement")
    op, unit = q["operator"], q.get("unit")
    units = expected[0] if isinstance(expected[0], tuple) else (expected[0],)
    require(op in expected[1] and unit in units, "Wrong operator or unit")
    effect = op == "mean-difference"
    keys = {"value", "upper", "unit", "operator"}
    require(q.keys() == (keys | {"ci95"} if effect else keys), "Invalid measurement fields")
    low, high = q["value"], q["upper"]
    require(number(low) and (effect or low > 0), "Invalid value")
    if op == "range":
        require(number(high) and low < high, "Invalid range")
    else:
        require(high is None, "Unexpected upper bound")
    if unit == "days/week":
        require(type(low) is int and low <= 7, "Invalid days per week")
    if unit == "%1RM":
        require((high or low) <= 100, "Invalid load")
    if effect:
        ci = q["ci95"]
        require(isinstance(ci, list) and len(ci) == 2 and all(map(number, ci))
                and ci[0] <= low <= ci[1], "Invalid confidence interval")
        require(c["outcome"].startswith("mvpa-") and c["comparator"]
                and c["result"] in ("unresolved", "benefit" if ci[0] > 0 else "no-clear-difference")
                and ci[1] >= 0, "Check effect direction")
        return op, low, high, unit, *ci
    return op, low, high, unit, None, None


def locations(row, places, archive):
    """Check known anchor formats after verifying the archived bytes."""
    fmt = row["material"]
    if fmt == "pdf":
        require(all(matches(r"PDF [1-9][0-9]*( · .+)?", p) for p in places), "Invalid PDF locator")
        return  # PDF page content is reviewed visually.
    if not archive:
        return
    path = archive / (row["id"] + "." + evidence.EXT[fmt])
    raw = path.read_bytes()
    require(digest(raw) == row["sha256"], "Archive changed before anchor check")
    if fmt == "html":
        html = raw.decode("utf-8")
        require(all(p in html for p in places), "Missing web heading")
    else:
        body = ET.fromstring(raw).find("body")
        require(body is not None, "Missing JATS body")
        ids = {n.get("id") for n in body.iter() if n.get("id")}
        titles = {n.text for n in body.iter("title")}
        for place in places:
            anchor = place.partition(" · ")[0]
            require(anchor in ids or anchor in titles, f"Missing article anchor {anchor}")


def digest(data):
    return hashlib.sha256(data).hexdigest()


def validate(doc, records, archive=None):
    require(isinstance(doc, dict) and doc.keys() == {"schema", "registry", "registry_sha256",
            "scopes", "claims"} and type(doc["schema"]) is int and doc["schema"] == 1, "Wrong schema")
    scopes, claims = doc["scopes"], doc["claims"]
    require(isinstance(scopes, dict) and scopes and isinstance(claims, list) and claims, "Empty DB")
    places = defaultdict(set)
    for key, s in scopes.items():
        require(token(key) and isinstance(s, dict) and s.keys() == set(SCOPES), "Invalid scope")
        require(all(plain(s[k]) for k in SCOPES if k not in ("age_min", "age_max"))
                and s["domain"] in DOMAINS, "Invalid scope detail")
        lo, hi = s["age_min"], s["age_max"]
        require((lo is None and hi is None) or
                (type(lo) is int and lo >= 0 and (hi is None or type(hi) is int and hi >= lo)),
                "Invalid age bounds")
        r = records.get(s["source"])
        require(r and r["status"] == "catalogued" and r["material"] != "abstract",
                "Unknown, held, withdrawn or abstract-only source")
        places[s["source"]].add(s["location"])
    groups = defaultdict(list)
    seen, assertions, used = set(), set(), set()
    for c in claims:
        require(isinstance(c, dict) and c.keys() == set(FIELDS) | {"measure"}, "Invalid claim")
        require(all(token(c[k]) for k in ("id", "intervention", "scope", "outcome", "result"))
                and c["result"] in RESULTS and c["scope"] in scopes, "Unknown claim or scope")
        require(all(plain(c[k]) for k in ("location", "ko", "en"))
                and (c["comparator"] is None or token(c["comparator"])), "Invalid claim details")
        require(c["id"] not in seen, "Duplicate claim ID")
        seen.add(c["id"])
        used.add(c["scope"])
        source = scopes[c["scope"]]["source"]
        grade = None
        if source == "who" and c["result"] in ("guidance", "conditional"):
            strength = "strong" if c["result"] == "guidance" else "conditional"
            grade = strength + " / moderate certainty"
        require(c["grade"] == grade, "Unexpected or missing grade")
        places[source].add(c["location"])
        identity = tuple(c[k] for k in ("scope", "intervention", "comparator", "outcome"))
        require((identity, c["location"]) not in assertions, "Duplicate claim")
        assertions.add((identity, c["location"]))
        require(c["conflict"] is None if c["result"] != "unresolved" else token(c["conflict"]),
                "Missing or unexpected conflict")
        groups[identity].append(c)
        measurement(c)
    require(used == scopes.keys(), "Orphan scope")
    conflicts = set()
    for group in groups.values():
        key = group[0]["conflict"]
        if len(group) == 1:
            require(key is None, "Orphan conflict")
        else:
            require(key and key not in conflicts and all(c["conflict"] == key for c in group)
                    and any(c["measure"] != group[0]["measure"] for c in group),
                    "Repeated comparison must have a distinct unresolved conflict")
            conflicts.add(key)
    for source, anchors in places.items():
        locations(records[source], anchors, archive)


SQL = """
CREATE TABLE snapshot(schema INTEGER, registry TEXT, registry_sha256 TEXT,
                      claims_sha256 TEXT, verified_archive INTEGER);
CREATE TABLE source(id TEXT PRIMARY KEY, title TEXT, author TEXT, year INTEGER,
                    version TEXT, url TEXT, doi TEXT, pmcid TEXT, kind TEXT,
                    material TEXT, rights TEXT, sha256 TEXT);
CREATE TABLE related(source_id TEXT REFERENCES source, related_id TEXT,
                     PRIMARY KEY(source_id, related_id));
CREATE TABLE scope(id TEXT PRIMARY KEY, source TEXT REFERENCES source, domain TEXT,
                   age_min INTEGER, age_max INTEGER, location TEXT, population TEXT,
                   setting TEXT, period TEXT, exclusion TEXT);
CREATE TABLE assertion(id TEXT PRIMARY KEY, scope TEXT REFERENCES scope, location TEXT,
                       intervention TEXT, comparator TEXT, outcome TEXT, result TEXT,
                       ko TEXT, en TEXT, grade TEXT, conflict TEXT, operator TEXT,
                       value REAL, upper_value REAL, unit TEXT, ci_low REAL, ci_high REAL);
CREATE INDEX outcome_index ON assertion(outcome);
CREATE INDEX scope_index ON assertion(scope);
CREATE VIEW audit AS
 SELECT a.*, p.domain, p.age_min, p.age_max, p.location AS population_location,
        p.population, p.setting, p.period, p.exclusion, s.id AS source_id,
        s.title, s.author, s.year, s.version, s.url, s.doi, s.pmcid, s.kind,
        s.material, s.rights, s.sha256, m.registry, m.claims_sha256
 FROM assertion a JOIN scope p ON a.scope=p.id JOIN source s ON p.source=s.id
 CROSS JOIN snapshot m;
CREATE VIEW research AS SELECT * FROM audit WHERE conflict IS NULL;
"""


def database(archive=None):
    raw = DATA.read_bytes()
    require(digest(raw) == SNAPSHOT_SHA256, "Knowledge snapshot changed. Recheck claims")
    doc = json.loads(raw, object_pairs_hook=evidence.unique_keys)
    path = max(evidence.ROOT.glob("*.jsonl"), default=None)
    require(path, "Missing catalogue")
    catalogue = path.read_bytes()
    require(isinstance(doc, dict) and doc.get("registry") == path.stem and
            doc.get("registry_sha256") == digest(catalogue), "Catalogue changed. Recheck sources")
    records = evidence.parse(path, catalogue)
    if archive:
        evidence.verify(records, archive)
    validate(doc, records, archive)
    db = sqlite3.connect(":memory:")
    db.row_factory = sqlite3.Row
    try:
        db.execute("PRAGMA foreign_keys = ON")
        db.executescript(SQL)
        with db:
            db.execute("INSERT INTO snapshot VALUES (?,?,?,?,?)",
                       (1, path.stem, doc["registry_sha256"], digest(raw), int(archive is not None)))
            for key in sorted({s["source"] for s in doc["scopes"].values()}):
                r = records[key]
                db.execute("INSERT INTO source VALUES (?,?,?,?,?,?,?,?,?,?,?,?)", [r[k] for k in SOURCES])
                related = set(r["related"]) | {i for i, x in records.items() if key in x["related"]}
                db.executemany("INSERT INTO related VALUES (?,?)", [(key, i) for i in sorted(related)])
            for key, s in doc["scopes"].items():
                db.execute("INSERT INTO scope VALUES (?,?,?,?,?,?,?,?,?,?)", [key, *(s[k] for k in SCOPES)])
            for c in doc["claims"]:
                db.execute("INSERT INTO assertion VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                           [*(c[k] for k in FIELDS), *measurement(c)])
        db.execute("PRAGMA query_only = ON")
        return db
    except Exception:
        db.close()
        raise


def save(db, target):
    # Publish only a complete snapshot, without replacing a previous file.
    with tempfile.TemporaryDirectory(dir=target.parent) as directory:
        temp = Path(directory) / "snapshot.sqlite"
        with closing(sqlite3.connect(temp)) as dest:
            db.backup(dest)
            require(dest.execute("PRAGMA integrity_check").fetchone() == ("ok",), "Invalid database")
        os.link(temp, target)


def search(db, *, domain=None, source=None, outcome=None, age=None, audit=False):
    view = "audit" if audit else "research"
    terms, params = [], []
    for column, value in (("domain", domain), ("source_id", source), ("outcome", outcome)):
        if value is not None:
            terms.append(column + " = ?")
            params.append(value)
    if age is not None:
        require(type(age) is int and 0 <= age < 2**63, "Invalid age")
        terms.append("age_min <= ? AND (age_max IS NULL OR age_max >= ?)")
        params.extend([age, age])
    where = " WHERE " + " AND ".join(terms) if terms else ""
    return [dict(row) for row in db.execute(f"SELECT * FROM {view}{where} ORDER BY id", params)]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--archive", type=Path)
    parser.add_argument("--save", type=Path, help="Write a complete DB to a new path")
    parser.add_argument("--domain", choices=DOMAINS)
    parser.add_argument("--source")
    parser.add_argument("--outcome")
    parser.add_argument("--age", type=int)
    parser.add_argument("--audit", action="store_true", help="Include unresolved assertions")
    args = parser.parse_args()
    try:
        with closing(database(args.archive)) as db:
            rows = search(db, domain=args.domain, source=args.source, outcome=args.outcome,
                          age=args.age, audit=args.audit)
            if args.save:
                save(db, args.save)
            print(json.dumps(rows, ensure_ascii=False, indent=2))
    except (ValueError, OSError, sqlite3.Error, ET.ParseError) as exc:
        parser.error(str(exc))


if __name__ == "__main__":
    main()
