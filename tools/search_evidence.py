"""Search reviewed exercise claims from a single Korean question on stdin."""
import argparse
import json
from pathlib import Path
import sqlite3
import subprocess
import sys
import xml.etree.ElementTree as ET

from tools import check_answer
from tools.evidence import require

HERE = Path(__file__).parent
ENGINE = HERE / "retrieval.mjs"


def page(lib):
    # Inline the same two ES modules to support file: without a web server.
    module = ENGINE.read_text(encoding="utf-8")
    dependency = "import {check, example} from './literature.mjs'\n"
    require(module.startswith(dependency), "Unexpected search dependencies")
    script = check_answer.ENGINE.read_text(encoding="utf-8") + "\n" + module[len(dependency):]
    data = json.dumps(lib, ensure_ascii=False).replace("<", r"\u003c")
    template = (HERE / "retrieval.html").read_text(encoding="utf-8")
    return template.replace("/* ENGINE */", script).replace("<!-- DATA -->", data)


def search(lib, query, age=None, source=None):
    request = {"query": query, "age": age, "source": source}
    run = subprocess.run(["node", ENGINE], input=json.dumps([lib, request]).encode(),
                         capture_output=True, timeout=10)
    require(run.returncode == 0, "Check the one-line question, age, source ID and Node.js installation")
    return json.loads(run.stdout)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--archive", type=Path)
    parser.add_argument("--age", type=int)
    parser.add_argument("--source")
    parser.add_argument("--html", type=Path, help="Save a standalone search page at a new path")
    args = parser.parse_args()
    try:
        lib = check_answer.library(args.archive)
        if args.html:
            require(args.age is None and args.source is None, "Set filters in the page")
            check_answer.publish(args.html, page(lib))
        else:
            raw = sys.stdin.buffer.read(1603)
            require(len(raw) <= 1602, "Question too long")
            query = raw.decode("utf-8").removesuffix("\n").removesuffix("\r")
            print(json.dumps(search(lib, query, args.age, args.source), ensure_ascii=False, indent=2))
    except (ValueError, OSError, sqlite3.Error, ET.ParseError, subprocess.TimeoutExpired) as exc:
        parser.error(str(exc))


if __name__ == "__main__":
    main()
