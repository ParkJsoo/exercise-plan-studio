"""Check cited Korean claims offline or export the same checker as a standalone page."""
import argparse
from contextlib import closing
import hashlib
import json
import os
from pathlib import Path
import sqlite3
import subprocess
import sys
import tempfile
import xml.etree.ElementTree as ET

from tools import evidence, knowledge

HERE = Path(__file__).parent
ENGINE = HERE / "literature.mjs"
# The wording and the short citation keys belong to this reviewed edition.
V1 = "32603e6b90bad134d7a7d37e77d4e091523c030e6af7f8f00c7c9635e0ddd690"


def library(archive=None):
    with closing(knowledge.database(archive)) as db:
        snapshot = dict(db.execute("SELECT * FROM snapshot").fetchone())
        evidence.require(snapshot["claims_sha256"] == V1, "Review wording against the new edition")
        rows = knowledge.search(db, audit=True)
    path = evidence.ROOT / (snapshot["registry"] + ".jsonl")
    raw = path.read_bytes()
    evidence.require(knowledge.digest(raw) == snapshot["registry_sha256"], "Catalogue changed")
    records = evidence.parse(path, raw)
    return {
        "snapshot": snapshot,
        "rows": rows,
        "sources": [{k: r[k] for k in ("id", "status", "notice", "material", "version", "url")}
                    for r in records.values()],
    }


def page(lib):
    # Embed data as inert JSON, not as part of the executable module.
    template = (HERE / "literature.html").read_text(encoding="utf-8")
    data = json.dumps(lib, ensure_ascii=False).replace("<", r"\u003c")
    return template.replace("/* ENGINE */", ENGINE.read_text(encoding="utf-8")).replace("<!-- DATA -->", data)


def publish(target, output):
    with tempfile.TemporaryDirectory(dir=target.parent) as directory:
        temp = Path(directory) / "checker.html"
        temp.write_text(output, encoding="utf-8")
        os.link(temp, target)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--archive", type=Path)
    parser.add_argument("--html", type=Path, help="Write an offline checker to a new file")
    parser.add_argument("--age", type=int)
    parser.add_argument("--scope")
    args = parser.parse_args()
    try:
        lib = library(args.archive)
        if args.html:
            evidence.require(args.age is None and args.scope is None, "Set filters in the page")
            publish(args.html, page(lib))
            return
        raw = sys.stdin.buffer.read(100001)
        evidence.require(len(raw) <= 100000, "Answer too long")
        request = dict(answer=raw.decode("utf-8"), age=args.age, scope=args.scope)
        data = json.dumps(request, sort_keys=True).encode()
        run = subprocess.run(["node", ENGINE], input=json.dumps([lib, request]).encode(),
                             capture_output=True, timeout=10)
        evidence.require(run.returncode == 0, "Invalid answer or filters. Check input limits and Node.js")
        result = json.loads(run.stdout)
        result["input_sha256"] = hashlib.sha256(data).hexdigest()
        print(json.dumps(result, ensure_ascii=False, indent=2))
    except (OSError, ValueError, sqlite3.Error, ET.ParseError, subprocess.TimeoutExpired) as exc:
        parser.error(str(exc))


if __name__ == "__main__":
    main()
