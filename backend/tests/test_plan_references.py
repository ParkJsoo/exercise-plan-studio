import json
from pathlib import Path
import subprocess

import pytest

from tools.check_answer import library


ROOT = Path(__file__).resolve().parents[2]


def export(data):
    return subprocess.run(["node", ROOT / "tools/plan_references.mjs"], input=json.dumps(data),
                          text=True, capture_output=True, timeout=10)


def test_plan_references_match_checked_catalogue():
    result = export(library())
    assert result.returncode == 0, result.stderr
    assert result.stdout == (ROOT / "frontend/src/studio/plan/references.ts").read_text(encoding="utf-8")


@pytest.mark.parametrize("change", ["withdrawn", "notice", "version", "conflict"])
def test_unsafe_plan_reference_stops_publication(change):
    data = library()
    source = next(s for s in data["sources"] if s["id"] == "who")
    if change == "conflict":
        next(r for r in data["rows"] if r["id"] == "who-start")["conflict"] = "disputed"
    else:
        source["status" if change == "withdrawn" else change] = change
    result = export(data)
    assert result.returncode != 0 and not result.stdout
