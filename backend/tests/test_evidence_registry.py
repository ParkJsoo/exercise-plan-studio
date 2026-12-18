import hashlib
import json
import sys

import pytest

from tools import evidence


FIRST = evidence.ROOT / "2026-12-18.jsonl"


def snapshot(tmp_path, *rows):
    path = tmp_path / FIRST.name
    path.write_text("".join(json.dumps(r) + "\n" for r in rows))
    return evidence.read(path)


def test_published_catalogue_and_history():
    assert hashlib.sha256(FIRST.read_bytes()).hexdigest() == (
        "0fe3e852c814e8207b541d9b35dc9a01496892da755027e4e3e877a8f6a01dfc")
    rows = evidence.read(FIRST)
    assert len(rows) == 28
    assert rows["pmid-26473759"]["status"] == "hold"
    assert rows["pmid-33239350"]["related"] == ["who"]
    previous = {}
    for path in sorted(evidence.ROOT.glob("*.jsonl")):
        current = evidence.read(path)
        list(evidence.changes(previous, current))
        previous = current


@pytest.mark.parametrize("bad", [
    {"id": "../escape"}, {"year": 2027}, {"locator": " "}, {"population": {"ko": "성인"}},
    {"limit": {"ko": "제한", "en": ""}}, {"topics": ["a", "a"]}, {"status": "approved"},
    {"rights": "free"}, {"url": "https://user@host.org"}, {"sha256": "a" * 63},
    {"status": "withdrawn"}, {"notice": "https://example.org/alert"},
    {"related": ["kr"]}, {"related": ["missing"]}, {"pmcid": "PMC42"},
])
def test_bad_institutional_records(tmp_path, bad):
    with pytest.raises(ValueError):
        snapshot(tmp_path, evidence.read(FIRST)["kr"] | bad)


def test_no_duplicate_json_keys(tmp_path):
    path = tmp_path / FIRST.name
    path.write_text('{"status":"hold","status":"catalogued"}')
    with pytest.raises(ValueError, match="Duplicate JSON key"):
        evidence.read(path)


def test_paper_identifiers_and_scope(tmp_path):
    rows = evidence.read(FIRST)
    a, b = rows["pmid-41843416"] | {"related": []}, rows["pmid-34757594"]
    assert len(snapshot(tmp_path, a, b)) == 2
    for override in ({"doi": a["doi"].upper()}, {"pmcid": a["pmcid"]}, {"pmcid": None},
                     {"url": a["url"]}, {"material": "abstract"}, {"sha256": a["sha256"]}):
        with pytest.raises(ValueError):
            snapshot(tmp_path, a, b | override)
    with pytest.raises(ValueError, match="Abstract"):
        snapshot(tmp_path, rows["pmid-38970765"] | {"locator": "Results"})


def test_changes_distinguish_source_and_annotation():
    rows = evidence.read(FIRST)
    old = rows["pmid-41843416"]
    key = old["id"]
    previous = {key: old}
    for change in ({"sha256": "1" * 64}, {"limit": rows["kr"]["limit"]},
                   {"status": "withdrawn", "notice": "https://example.org/update"}):
        assert list(evidence.changes(previous, {key: old | change})) == [(key, sorted(change))]
    for broken in ({}, {key: old | {"doi": "10.1234/test"}}, {key: old | {"pmcid": "PMC22"}}):
        with pytest.raises(ValueError):
            list(evidence.changes(previous, broken))


def test_missing_changed_and_linked_files(tmp_path):
    example = b"local example"
    row = evidence.read(FIRST)["kr"] | {"sha256": hashlib.sha256(example).hexdigest()}
    rows = {"kr": row}
    path = tmp_path / "kr.pdf"
    with pytest.raises(ValueError):
        evidence.verify(rows, tmp_path)
    path.write_bytes(example)
    evidence.verify(rows, tmp_path)
    path.write_bytes(b"changed")
    with pytest.raises(ValueError):
        evidence.verify(rows, tmp_path)
    other = tmp_path / "other"
    other.write_bytes(example)
    path.unlink()
    path.symlink_to(other)
    with pytest.raises(ValueError):
        evidence.verify(rows, tmp_path)


def test_query_keeps_hold_visible(monkeypatch, capsys):
    monkeypatch.setattr(sys, "argv", ["evidence", "--snapshot", str(FIRST), "--topic", "screening"])
    evidence.main()
    output = capsys.readouterr().out
    assert "[hold] pmid-26473759" in output and "10.1249/mss.0000000000000851" in output
    assert "pmid-41843416" not in output


@pytest.mark.parametrize("host", [".", "...", ".invalid", "bad..org", "-x.org", "x-.org",
                                  "q" * 64 + ".org", "foo_bar.org"])
def test_notice_needs_a_valid_host(tmp_path, host):
    held = evidence.read(FIRST)["pmid-26473759"]
    with pytest.raises(ValueError, match="notice"):
        snapshot(tmp_path, held | {"notice": f"https://{host}/erratum"})


def test_doi_case_is_a_display_change(tmp_path):
    paper = evidence.read(FIRST)["pmid-41843416"] | {"related": []}
    old = snapshot(tmp_path, paper)
    revised = snapshot(tmp_path, paper | {"doi": paper["doi"].upper()})
    assert list(evidence.changes(old, revised)) == [(paper["id"], ["doi"])]


def test_url_duplicates_ignore_host_case_only(tmp_path):
    entry = evidence.read(FIRST)["who"] | {"url": "https://example.org/Page?q=Words"}
    other = entry | {"id": "second", "sha256": "f" * 64}
    with pytest.raises(ValueError, match="Duplicate url"):
        snapshot(tmp_path, entry, other | {"url": "HTTPS://EXAMPLE.ORG/Page?q=Words"})
    for tail in ("page?q=Words", "Page?q=words"):
        assert len(snapshot(tmp_path, entry, other | {"url": "https://example.org/" + tail})) == 2
