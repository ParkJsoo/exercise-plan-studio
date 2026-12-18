from contextlib import closing
import json
from pathlib import Path
import sqlite3
import sys

import pytest

from tools import evidence, knowledge as k


@pytest.fixture
def snapshot():
    doc = json.loads(k.DATA.read_bytes())
    return doc, evidence.read(evidence.ROOT / (doc["registry"] + ".jsonl"))


def test_snapshot_provenance_and_conflicts(snapshot):
    doc, records = snapshot
    with closing(k.database()) as db:
        assert db.execute("PRAGMA foreign_key_check").fetchall() == []
        assert db.execute("SELECT count(*) FROM source").fetchone()[0] == 8
        assert tuple(db.execute("SELECT * FROM snapshot").fetchone()) == (
            1, doc["registry"], doc["registry_sha256"], k.SNAPSHOT_SHA256, 0)
        refs = {tuple(r) for r in db.execute("SELECT * FROM related")}
        assert ("who", "pmid-33239350") in refs
        assert ("pmid-41843416", "pmid-37414459") in refs
        assert ("pmid-37414459", "pmid-41843416") in refs
        with pytest.raises(sqlite3.OperationalError):
            db.execute("DELETE FROM assertion")

        all_rows = k.search(db, audit=True)
        assert len(all_rows) == len(doc["claims"]) == 45
        for row in all_rows:
            source = records[row["source_id"]]
            assert all(row[f] == source[f] for f in ("sha256", "version", "url", "rights"))
            assert row["location"] and row["population_location"] and row["exclusion"]
        held = {r["id"]: r for r in all_rows if r["conflict"]}
        assert len(held) == 6
        assert {r["result"] for r in held.values()} == {"unresolved"}
        assert {held["rt-strength-" + key]["unit"] for key in ("days", "sessions")} == {
            "days/week", "sessions/week"}
        assert {(held["power-" + key]["operator"], held["power-" + key]["value"])
                for key in ("table", "text")} == {("below", 24), ("at-most", 24)}
        assert {held["care-report-" + key]["ci_high"] for key in ("results", "discussion")} == {
            41.8, 42.8}
        rows = k.search(db)
        assert len(rows) == 39 and all(not r["conflict"] for r in rows)


def test_age_scope_units_and_grading():
    with closing(k.database()) as db:
        assert {r["source_id"] for r in k.search(db, domain="activity", age=18)} == {"who"}
        for age in (19, 64):
            rows = k.search(db, domain="activity", age=age, outcome="weekly-strength")
            assert {(r["source_id"], r["grade"], r["value"], r["unit"]) for r in rows} == {
                ("kr", None, 2, "days/week"), ("who", "strong / moderate certainty", 2, "days/week")}
        assert k.search(db, domain="activity", age=65) == []
        assert k.search(db, source="pmid-35197242", age=35) == []
        assert k.search(db, source="kr' OR 1=1 --") == []
        for age in (-1, True, 1.5, 2**63):
            with pytest.raises(ValueError):
                k.search(db, age=age)
        by_id = {r["id"]: r for r in k.search(db, outcome="hypertrophy")}
        assert by_id["rt-growth-volume"]["unit"] == "sets/muscle/week"
        assert by_id["rt-growth-frequency"]["result"] == "no-clear-difference"
        assert "90" in by_id["rt-rest-growth"]["exclusion"]


def test_counselling_measurement_and_contact_types():
    with closing(k.database()) as db:
        rows = k.search(db, source="pmid-35197242")
        assert all(r["operator"] == "mean-difference" and r["unit"] == "min/week" for r in rows)
        assert {r["id"]: (r["value"], r["ci_low"], r["ci_high"]) for r in rows} == {
            "care-overall": (14.4, 4.2, 24.6), "care-device": (4.1, -1.7, 9.9),
            "brief-device": (0.6, -4.1, 5.3), "brief-report": (11, -5.6, 27.5)}
        assert {r["id"] for r in rows if r["result"] == "benefit"} == {"care-overall"}
        assert {r["id"] for r in rows if r["intervention"] == "single-contact-up-to-30-min"} == {
            "brief-device", "brief-report"}


@pytest.mark.parametrize("source", ["unknown", "pmid-26473759", "abstract", "withdrawn"])
def test_unsuitable_source(snapshot, source):
    doc, records = snapshot
    if source == "withdrawn":
        records["kr"]["status"] = "withdrawn"
    elif source == "abstract":
        records["kr"]["material"] = "abstract"
    else:
        doc["scopes"]["kr-adult"]["source"] = source
    with pytest.raises(ValueError, match="source"):
        k.validate(doc, records)


@pytest.mark.parametrize("key,update", [
    ("kr-strength-days", {"id": "kr-moderate"}),
    ("kr-moderate", {"scope": "unknown"}),
    ("kr-moderate", {"location": "PDF 0"}),
    ("kr-moderate", {"grade": "strong / moderate certainty"}),
    ("who-extra", {"grade": None}),
    ("power-text", {"conflict": None, "result": "benefit"}),
    ("power-text", {"conflict": "other"}),
    ("power-text", {"location": "T6 · Power"}),
    ("rt-growth", {"conflict": "unknown", "result": "unresolved"}),
    ("brief-report", {"result": "benefit"}),
    ("brief-device", {"measure": None}),
])
def test_corrupted_claim(snapshot, key, update):
    doc, records = snapshot
    next(c for c in doc["claims"] if c["id"] == key).update(update)
    with pytest.raises(ValueError):
        k.validate(doc, records)


@pytest.mark.parametrize("key,update", [
    ("kr-strength-days", {"unit": "sessions/week"}),
    ("kr-strength-days", {"value": 8}),
    ("kr-moderate", {"upper": 50}),
    ("kr-moderate", {"value": True}),
    ("rt-strength-load", {"value": 101}),
    ("power-text", {"operator": "at-most"}),
    ("care-overall", {"ci95": [25, 41]}),
    ("brief-device", {"ci95": [0, float("inf")]}),
    ("brief-device", {"operator": "range"}),
])
def test_corrupted_measure(snapshot, key, update):
    doc, records = snapshot
    next(c for c in doc["claims"] if c["id"] == key)["measure"].update(update)
    with pytest.raises(ValueError):
        k.validate(doc, records)


def test_changed_inputs(monkeypatch, tmp_path):
    with pytest.raises(ValueError, match="Missing"):
        k.database(tmp_path)
    with monkeypatch.context() as patch:
        copy = tmp_path / "edited.json"
        copy.write_bytes(k.DATA.read_bytes() + b" ")
        patch.setattr(k, "DATA", copy)
        with pytest.raises(ValueError, match="snapshot changed"):
            k.database()
    path = max(evidence.ROOT.glob("*.jsonl"))
    (tmp_path / path.name).write_bytes(path.read_bytes() + b" ")
    monkeypatch.setattr(evidence, "ROOT", tmp_path)
    with pytest.raises(ValueError, match="Catalogue changed"):
        k.database()


def test_catalogue_replaced_after_read(monkeypatch, tmp_path):
    original = max(evidence.ROOT.glob("*.jsonl"))
    path = tmp_path / original.name
    path.write_bytes(original.read_bytes())
    monkeypatch.setattr(evidence, "ROOT", tmp_path)
    read_bytes = Path.read_bytes

    def replace_after_read(file):
        raw = read_bytes(file)
        if file == path:
            file.write_bytes(b"")
        return raw

    monkeypatch.setattr(Path, "read_bytes", replace_after_read)
    with closing(k.database()) as db:
        assert len(k.search(db)) == 39
    assert path.stat().st_size == 0
    with pytest.raises(ValueError, match="Catalogue changed"):
        k.database()


def test_archive_anchors(tmp_path):
    xml = b'<article><body><sec id="s"><title>Scope</title></sec></body></article>'
    row = {"material": "jats", "id": "article", "sha256": k.digest(xml)}
    (tmp_path / "article.xml").write_bytes(xml)
    k.locations(row, ["s · Section", "Scope"], tmp_path)
    with pytest.raises(ValueError, match="anchor"):
        k.locations(row, ["absent"], tmp_path)
    (tmp_path / "article.xml").write_bytes(xml + b" ")
    with pytest.raises(ValueError, match="Archive changed"):
        k.locations(row, ["Scope"], tmp_path)
    html = b"<h2>Scope</h2>"
    (tmp_path / "article.html").write_bytes(html)
    with pytest.raises(ValueError, match="heading"):
        k.locations(dict(row, material="html", sha256=k.digest(html)), ["absent"], tmp_path)


def test_cli_filters_but_saves_complete_db(monkeypatch, tmp_path, capsys):
    path = tmp_path / "research.sqlite"
    monkeypatch.setattr(sys, "argv", ["knowledge", "--outcome", "power", "--save", str(path)])
    k.main()
    assert [r["id"] for r in json.loads(capsys.readouterr().out)] == ["rt-power-load"]
    with closing(sqlite3.connect(path)) as db:
        assert db.execute("SELECT count(*) FROM audit").fetchone() == (45,)
        assert db.execute("SELECT count(*) FROM research").fetchone() == (39,)
    original = path.read_bytes()
    with pytest.raises(SystemExit) as err:
        k.main()
    assert err.value.code == 2
    assert path.read_bytes() == original and list(tmp_path.iterdir()) == [path]
