"""Inspect immutable exercise literature snapshots without fetching or serving content."""

import argparse
from collections import Counter
from datetime import date
import hashlib
import json
from pathlib import Path
import re
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1] / "data" / "evidence"
FIELDS = set("id title author year version kind url doi pmcid topics population limit "
             "locator material rights status notice related sha256".split())
KINDS = {"guideline", "guide", "position", "consensus", "statement", "overview",
         "review", "meta-analysis", "meta-regression", "trial"}
RIGHTS = {"unchecked", "KDCA: attribution, non-commercial, no changes", "CC BY 3.0", "CC BY 4.0", "CC BY-NC 4.0",
          "CC BY-NC-ND 4.0", "CC BY-NC-SA 3.0 IGO"}
EXT = {"pdf": "pdf", "html": "html", "jats": "xml", "abstract": "xml"}


def require(ok, message):
    if not ok:
        raise ValueError(message)


def plain(value):
    return isinstance(value, str) and value and value == value.strip() and value.isprintable()


def matches(pattern, value):
    return plain(value) and re.fullmatch(pattern, value)


def url(value):
    if not plain(value) or not value.isascii() or re.search(r"[\\\s]", value):
        return False
    parsed = urlsplit(value)
    host = parsed.hostname or ""
    labels = host.split(".")
    return (parsed.scheme == "https" and host == parsed.netloc.lower() and not parsed.fragment
            and len(host) <= 253 and len(labels) >= 2 and labels[-1].isalpha()
            and all(re.fullmatch(r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?", part)
                    for part in labels))


def unique_keys(pairs):
    require(len(dict(pairs)) == len(pairs), "Duplicate JSON key")
    return dict(pairs)


def validate(r, checked):
    require(isinstance(r, dict) and r.keys() == FIELDS, "Invalid record fields")
    require(matches("[a-z][a-z0-9-]*", r["id"]), "Invalid source ID")
    require(all(plain(r[k]) for k in ("title", "author", "version", "locator", "kind",
                                      "material", "rights", "status")), "Missing source detail")
    require(type(r["year"]) is int and 1800 <= r["year"] <= checked.year, "Invalid year")
    require(r["kind"] in KINDS and r["material"] in EXT, "Invalid publication or material")
    require(r["rights"] in RIGHTS, "Unknown rights marker")
    require(url(r["url"]) and matches("[0-9a-f]{64}", r["sha256"]), "Invalid URL or SHA-256")
    require(r["status"] in ("catalogued", "hold", "withdrawn"), "Invalid status")
    require(r["notice"] is None if r["status"] == "catalogued" else url(r["notice"]),
            "Check notice and status")
    for k in ("population", "limit"):
        require(isinstance(r[k], dict) and r[k].keys() == {"ko", "en"}
                and all(plain(v) for v in r[k].values()), "Missing bilingual scope")
    for key in ("topics", "related"):
        values = r[key]
        require(isinstance(values, list) and all(matches("[a-z][a-z0-9-]*", v) for v in values)
                and len(values) == len(set(values)), "Invalid or repeated tag or link")
    require(r["topics"] and r["id"] not in r["related"], "Missing topic or self-reference")
    if r["material"] in ("jats", "abstract"):
        require(matches("pmid-[1-9][0-9]*", r["id"]) and
                r["url"] == f"https://pubmed.ncbi.nlm.nih.gov/{r['id'][5:]}/", "PMID mismatch")
        require(matches(r"10\.\d{4,9}/[-._;()/:a-zA-Z0-9]+", r["doi"]), "Invalid DOI")
        require(matches("PMC[1-9][0-9]*", r["pmcid"]) or
                (r["pmcid"] is None and r["material"] == "abstract"), "Invalid PMCID")
        require((r["locator"] == "Abstract") == (r["material"] == "abstract"),
                "Abstract and section mismatch")
    else:
        require(not r["id"].startswith("pmid-") and r["doi"] is None and r["pmcid"] is None,
                "Unexpected journal identifiers")


def read(path):
    return parse(path, path.read_bytes())


def parse(path, raw):
    checked = date.fromisoformat(path.stem)
    require(path.stem == checked.isoformat(), "Use YYYY-MM-DD.jsonl")
    records = {}
    seen = {k: set() for k in ("id", "doi", "pmcid", "url", "sha256")}
    for line_no, line in enumerate(raw.decode("utf-8").splitlines(), 1):
        try:
            r = json.loads(line, object_pairs_hook=unique_keys)
            validate(r, checked)
            for key, values in seen.items():
                if r[key] is not None:
                    value = r[key].lower() if key == "doi" else r[key]
                    if key == "url":
                        parsed = urlsplit(value)
                        value = parsed._replace(netloc=parsed.netloc.lower()).geturl()
                    require(value not in values, f"Duplicate {key}")
                    values.add(value)
            records[r["id"]] = r
        except ValueError as exc:
            raise ValueError(f"{path.name}:{line_no}: {exc}") from exc
    require(records, "Empty catalogue")
    for r in records.values():
        require(set(r["related"]) <= records.keys(), f"Unknown related ID for {r['id']}")
    return records


def changes(previous, current):
    require(previous.keys() <= current.keys(), "Keep earlier IDs. Mark withdrawn sources explicitly")
    for key, r in current.items():
        if key not in previous:
            yield key, ["new"]
            continue
        old = previous[key]
        require((r["doi"] or "").lower() == (old["doi"] or "").lower()
                and (not old["pmcid"] or old["pmcid"] == r["pmcid"]),
                f"Source identity changed for {key}")
        fields = sorted(k for k in FIELDS if old[k] != r[k])
        if fields:
            yield key, fields


def verify(records, directory):
    for key, r in records.items():
        file = directory / f"{key}.{EXT[r['material']]}"
        require(file.is_file() and not file.is_symlink(), f"Missing or linked file for {key}")
        with file.open("rb") as stream:
            digest = hashlib.file_digest(stream, "sha256").hexdigest()
        require(digest == r["sha256"], f"Changed file for {key}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--snapshot", type=Path)
    parser.add_argument("--previous", type=Path)
    parser.add_argument("--verify", type=Path, help="Local files from the same collection")
    parser.add_argument("--topic")
    parser.add_argument("--id")
    parser.add_argument("--lang", choices=["ko", "en"], default="ko")
    args = parser.parse_args()
    try:
        path = args.snapshot or max(ROOT.glob("*.jsonl"))
        records = read(path)
        if args.previous:
            require(args.previous.stem < path.stem, "Expected an earlier snapshot")
            for key, fields in changes(read(args.previous), records):
                print(key, ", ".join(fields))
        if args.verify:
            verify(records, args.verify)
            print("SHA-256 OK", len(records))
        print(path.stem, len(records), dict(Counter(r["material"] for r in records.values())))
        print(dict(Counter(r["status"] for r in records.values())))
        if args.topic or args.id:
            selected = [r for r in records.values() if (not args.id or args.id == r["id"])
                        and (not args.topic or args.topic in r["topics"])]
            require(selected, "No matching sources")
            for r in selected:
                print(f"[{r['status']}] {r['id']}  {r['title']}  ({r['year']})")
                print(r["author"], r["version"], r["url"], r["doi"] or "")
                print(r["material"], r["locator"], r["rights"], r["notice"] or "")
                print(r["population"][args.lang], r["limit"][args.lang])
    except (OSError, ValueError) as exc:
        parser.error(str(exc))


if __name__ == "__main__":
    main()
