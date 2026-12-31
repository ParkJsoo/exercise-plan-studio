import json
from pathlib import Path

import pytest

from tools import llm_dashboard as lab


def test_offline_report_does_not_leak_markup_or_overwrite(tmp_path):
    data = lab.snapshot()
    assert data["history"] is None
    assert data["metrics"]["balanced"]["fresh"]["correct"] == 25
    assert data["demos"]["matched"] == 8 and data["demos"]["held"] == 4
    assert len(data["demos"]["traces"]) == 6
    data["cases"]["fresh"][0]["memo"] = "</script><img src=bad>"
    html = lab.page(data)
    assert "<img src=bad>" not in html and "<!-- DATA -->" not in html
    target = tmp_path / "report.html"
    lab.publish(target, html)
    with pytest.raises(FileExistsError):
        lab.publish(target, "new")
    assert target.read_text() == html


def test_registry_replays_and_excludes_extra_fields(tmp_path):
    splits = lab.fixtures()
    study = lab.read(lab.HERE / "balanced-result.json")
    folder = tmp_path / "runs" / "2026-12-27"
    folder.parent.mkdir()
    assert lab.history(tmp_path, splits) == []
    folder.mkdir()
    with pytest.raises(FileNotFoundError):
        lab.history(tmp_path, splits)
    (folder / "lock.json").write_text(json.dumps({"inputs": study["inputs"]}))
    results = {}
    for name, model in [("previous", "previous"), ("candidate", "weekly")]:
        labels = study["runs"][model]["labels"][:64]
        results[name] = dict(labels=labels, total=lab.score(splits["test"] + splits["challenge"], labels),
                             regression=lab.score(splits["test"], labels[:40]),
                             challenge=lab.score(splits["challenge"], labels[40:]))
    record = dict(week=folder.name, parent="initial", active="initial", results=results,
                  blockers=lab.blockers(results), training={"seconds": 42}, notes="private")
    path = folder / "record.json"
    path.write_text(json.dumps(record))
    rows = lab.history(tmp_path, splits)
    assert rows[0]["after"] == 49 and rows[0]["before"] == 52
    assert "private" not in json.dumps(rows)
    for change in [{"week": "2026-12-20"}, {"active": folder.name}, {"blockers": []},
                   {"training": {"seconds": -1}}]:
        path.write_text(json.dumps({**record, **change}))
        with pytest.raises(ValueError):
            lab.history(tmp_path, splits)
    results["candidate"]["labels"][0] = True
    path.write_text(json.dumps(record))
    with pytest.raises(ValueError):
        lab.history(tmp_path, splits)
    with pytest.raises(ValueError):
        lab.history(Path(tmp_path / "missing"), splits)
