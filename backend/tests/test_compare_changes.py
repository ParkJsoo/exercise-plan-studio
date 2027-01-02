"""A broken response must count as a failure without leaking the error body."""
import json
from http.client import BadStatusLine

import pytest

from tools import compare_changes


@pytest.mark.parametrize("error", [BadStatusLine, RecursionError])
def test_change_benchmark_keeps_failures_and_remaining_cases(monkeypatch, capsys, error):
    def fail(*args):
        raise error("synthetic private response")

    monkeypatch.setattr(compare_changes, "chat", fail)
    monkeypatch.setattr("sys.argv", ["compare_changes", "--model"])
    assert compare_changes.main() == 1
    output = capsys.readouterr()
    assert not output.err and "synthetic private" not in output.out
    rows = [json.loads(line) for line in output.out.splitlines()[1:]]
    assert len(rows) == 30
    assert sum(row["ok"] for row in rows if not row["model"]) == 15
    assert [row.get("error") for row in rows if row["model"]] == [error.__name__] * 15


def test_change_benchmark_does_not_log_arbitrary_token_fields(monkeypatch):
    monkeypatch.setattr(compare_changes, "chat", lambda *args: {
        "prompt_eval_count": "private", "eval_count": -1, "message": {"content": "{}"},
    })
    row = compare_changes.trial(0, True)
    assert not row["ok"] and "prompt" not in row and "generated" not in row
