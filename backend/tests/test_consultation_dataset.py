import hashlib
import json

import pytest

from evals import consultation as corpus


def case(key, note):
    return dict(id=key, family=key, memo=note, facts=[["intent", note]],
                forbidden=["이미 정했다"], reason="선택이 남아 있습니다.",
                target=dict(summary="선택 전이시군요.", question=note, check="선택지를 비교해 보세요."))


@pytest.fixture
def examples():
    return [case("a", "어느 공을 빌리죠?"), case("b", "어느 반으로 갈까요?"),
            case("c", "운동화는 어떤 걸 사죠?")]


def freeze(root, examples):
    hashes = {}
    for name, row in zip(corpus.SPLITS, examples, strict=True):
        data = (json.dumps(row, ensure_ascii=False) + "\n").encode()
        (root / f"{name}.jsonl").write_bytes(data)
        hashes[name] = hashlib.sha256(data).hexdigest()
    (root / "lock.json").write_text(json.dumps(hashes))


def test_spans_preserve_repeated_text():
    row = case("a", "다시? 다시? 어디죠?")
    row["facts"] = [["withdrawn", "다시?"], ["corrected", "다시?"], ["intent", "어디죠?"]]
    assert corpus.spans(row) == [("withdrawn", 0, 3), ("corrected", 4, 7), ("intent", 8, 12)]


@pytest.mark.parametrize("change", [
    {"facts": [["intent", "공을 빌리죠?"]]}, {"facts": [["fact", "어느 공을 빌리죠?"]]},
    {"facts": [["corrected", "어느"], ["intent", "공을 빌리죠?"]]},
    {"forbidden": []}, {"reason": "  "}, {"source": "extra"}, {"target": {}},
    {"reason": "연락처 010-0000-0000"}, {"id": "b"}, {"family": "C"},
])
def test_reject_invalid_and_overlapping_cases(tmp_path, examples, change):
    examples[0].update(change)
    freeze(tmp_path, examples)
    with pytest.raises(ValueError):
        corpus.load(tmp_path)


def test_quantity_variant_in_another_split(tmp_path, examples):
    examples[:2] = [case("a", "3회 할까요?"), case("b", "５ 회 할까요!")]
    freeze(tmp_path, examples)
    with pytest.raises(ValueError, match="Variant"):
        corpus.load(tmp_path)


def test_lock_checks_exact_content(tmp_path, examples):
    freeze(tmp_path, examples)
    with (tmp_path / "test.jsonl").open("a") as f:
        f.write(" ")
    with pytest.raises(ValueError, match="Changed"):
        corpus.load(tmp_path)
    with pytest.raises(ValueError, match="Duplicate"):
        corpus.parse('{"id":"a","id":"b"}')


def approval(lock, row):
    return dict(lock=lock, id=row["id"], reviewer="test-only", status="expert-approved",
                target=row["target"], reason="모의 검수")


def test_exports_only_reviewed_edits_to_original_split(tmp_path, examples):
    freeze(tmp_path, examples)
    lock, rows = corpus.load(tmp_path)
    reviews = tmp_path / "reviews.jsonl"
    decisions = [approval(lock, r) for r in examples[:2]]
    decisions[0]["target"]["summary"] = "공을 고르고 계시군요."
    reviews.write_text("\n".join(map(json.dumps, decisions)))
    dest = tmp_path / "out"
    assert corpus.export(lock, rows, reviews, dest) == {"train": 1, "valid": 1}
    assert sorted(p.name for p in dest.iterdir()) == ["train.jsonl", "valid.jsonl"]
    for split, row in zip(("train", "valid"), examples):
        messages = json.loads((dest / f"{split}.jsonl").read_text())["messages"]
        assert messages[1]["content"] == row["memo"]
        assert json.loads(messages[2]["content"]) == row["target"]
    with pytest.raises(FileExistsError):
        corpus.export(lock, rows, reviews, dest)


@pytest.mark.parametrize("change", [
    {"id": "c"}, {"status": "pending"}, {"status": "ai"}, {"reviewer": ""},
    {"lock": {}}, {"reason": ""}, {"target": dict(question="네?", summary="7번", check="확인")},
    {"target": dict(question="네?", summary="회원번호", check="확인")}, {"id": "a"},
])
def test_no_partial_export_on_bad_review(tmp_path, examples, change):
    freeze(tmp_path, examples)
    lock, rows = corpus.load(tmp_path)
    reviews = tmp_path / "reviews.jsonl"
    first, second = (approval(lock, r) for r in examples[:2])
    reviews.write_text(json.dumps(first) + "\n" + json.dumps(second | change))
    with pytest.raises(ValueError):
        corpus.export(lock, rows, reviews, tmp_path / "out")
    assert not (tmp_path / "out").exists()


def test_name_filter_quarantines_even_if_reviewed(tmp_path, examples):
    examples[0] = case("a", "선생님이 고른 공인가요?")
    examples[0]["target"]["question"] = "지도자가 고른 공인가요?"
    freeze(tmp_path, examples)
    lock, rows = corpus.load(tmp_path)
    reviews = tmp_path / "reviews.jsonl"
    reviews.write_text(json.dumps(approval(lock, examples[0])))
    with pytest.raises(ValueError, match="Ineligible"):
        corpus.export(lock, rows, reviews, tmp_path / "out")


def test_invalid_unicode_and_failed_export_allow_retry(tmp_path, examples, monkeypatch):
    freeze(tmp_path, examples)
    lock, rows = corpus.load(tmp_path)
    reviews = tmp_path / "reviews.jsonl"
    dest = tmp_path / "out"
    first, second = (approval(lock, r) for r in examples[:2])
    broken = second | {"target": second["target"] | {"summary": "잘못된 문자\ud800"}}
    reviews.write_text(json.dumps(first) + "\n" + json.dumps(broken))
    with pytest.raises(ValueError, match="Invalid or filtered target"):
        corpus.export(lock, rows, reviews, dest)
    assert not dest.exists()

    reviews.write_text(json.dumps(first) + "\n" + json.dumps(second))
    original = corpus.Path.open

    def interrupted(path, *args, **kwargs):
        if path == dest / "valid.jsonl":
            raise OSError("interrupted")
        return original(path, *args, **kwargs)

    with monkeypatch.context() as patch:
        patch.setattr(corpus.Path, "open", interrupted)
        with pytest.raises(OSError, match="interrupted"):
            corpus.export(lock, rows, reviews, dest)
    assert not dest.exists()
    assert corpus.export(lock, rows, reviews, dest) == {"train": 1, "valid": 1}
