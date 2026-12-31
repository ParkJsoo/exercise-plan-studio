import json
from dataclasses import replace

import pytest

from evals.selector.replay import replay
from evals.selector.task import HERE, Example, dataset, parse, score, selection_key, validate

ASK = Example("course", 2, "1.5km를 걸었어요. 반환점은 어디죠? 돌아오니 해가 졌어요.")
HOLD = Example("rain", 0, "수업이 있나요? 아니, 그건 묻지 않을게요.")


def test_prompt_uses_original_sentences_without_gold_or_family():
    assert ASK.sentences == ["1.5km를 걸었어요.", "반환점은 어디죠?", "돌아오니 해가 졌어요."]
    assert ASK.prompt() == replace(ASK, family="hidden", gold=0).prompt()
    assert ASK.supervised()["messages"] == [*ASK.prompt(), {"role": "assistant", "content": "2"}]
    assert json.loads(ASK.prompt()[-1]["content"])["2"] == ASK.sentences[1]


@pytest.mark.parametrize("raw", ["", "1.5", "-1", "2번", "4", "02", "1\n0", "０", "<think>1</think>2"])
def test_malformed_or_out_of_range_is_never_correct_abstention(raw):
    assert parse(raw, HOLD) is None
    assert parse(raw, ASK) is None


def test_score_includes_mistakes_and_invalid_answers():
    assert parse("<think>\n\n</think>\n\n2", ASK) == 2
    assert parse("0", HOLD) == 0
    assert score([ASK] * 3 + [HOLD] * 3, [1, 2, 0, 2, None, 0]) == {
        "total": 6, "correct": 2, "requests": 3, "exact_requests": 1, "wrong_sentence": 1,
        "missed": 1, "should_abstain": 3, "false_selections": 1, "invalid": 1,
    }
    with pytest.raises(ValueError):
        score([ASK, HOLD], [2])


@pytest.mark.parametrize("case", [
    replace(ASK, memo="새로운 문장. 반납 장소는요?"),
    replace(ASK, family="new", memo="2.4 km를 걸었어요! 반환점은 어디죠? 돌아오니 해가 졌어요."),
    replace(ASK, family="new", gold=True, memo="처음이에요. 뭐가 필요해요?"),
    replace(ASK, family="new", gold=3, memo="장비가 없어요. 어디서 빌리나요?"),
])
def test_reject_shared_family_normalized_duplicates_and_bad_targets(case):
    with pytest.raises(ValueError):
        validate({"train": [ASK, HOLD], "valid": [case, Example("cancel", 0, "그만할게요. 됐어요.")]})


def test_selection_tie_prefers_lower_false_selections_then_fewer_invalid():
    rows = [ASK, HOLD]
    assert selection_key(score(rows, [0, 0])) < selection_key(score(rows, [2, 1]))
    assert selection_key(score(rows, [0, 0])) < selection_key(score(rows, [None, 0]))


def test_published_snapshot():
    record = json.loads((HERE / "result.json").read_text())
    splits = dataset()
    metrics = replay(record, splits)
    assert [len(splits[k]) for k in ("train", "valid", "test")] == [84, 18, 40]
    assert record["selected"] == "126"
    assert [m["correct"] for m in metrics["valid"].values()] == [13, 14, 15, 14]
    for k, expected in {"rules": (37, 24, 1), "base": (30, 26, 10), "lora": (35, 25, 4)}.items():
        m = metrics["test"][k]
        assert (m["correct"], m["exact_requests"], m["false_selections"]) == expected
        assert m["invalid"] == m["wrong_sentence"] == 0
    record["test"]["lora"]["labels"].pop()
    with pytest.raises(ValueError):
        replay(record, splits)


def test_compare_selects_before_test_and_rejects_changed_adapter(tmp_path, monkeypatch):
    from evals.selector import compare
    from evals.selector.task import digest

    # Exercise the file protocol and split order without loading MLX on CI.
    splits = {"train": [ASK, HOLD], "valid": [ASK, HOLD], "test": [HOLD, ASK]}
    monkeypatch.setattr(compare, "dataset", lambda: splits)
    calls = []

    def fake_model(model, adapter, rows):
        step = adapter.name if adapter else "base"
        calls.append(step)
        if rows is splits["test"]:
            assert (tmp_path / "output" / "selected.json").exists()
            return [0, 2], [], 1
        assert rows is splits["valid"]
        return ([2, 0] if step in ("2", "3") else [2, 1]), [], 1

    def fixtures(name):
        folder = tmp_path / name
        folder.mkdir()
        checksums = {}
        for file in ("0000001_adapters.safetensors", "0000002_adapters.safetensors", "adapter_config.json"):
            (folder / file).write_text(name + file)
            checksums[file] = digest(folder / file)
        return {"seconds": 1, "files": checksums}

    first, second = fixtures("adapter"), fixtures("extension")
    second.update(extend=digest(HERE / "extend.py"), parent=first["files"]["0000002_adapters.safetensors"])
    (tmp_path / "extension" / "trained.json").write_text(json.dumps(second))
    lock = {"inputs": {}, "versions": {}, "model": {"model.safetensors": "fake"}}
    monkeypatch.setattr(compare, "verify_run", lambda *_: (lock, first))
    monkeypatch.setattr(compare, "infer", fake_model)
    (tmp_path / "output").mkdir()
    (tmp_path / "retry").mkdir()
    compare.evaluate(None, tmp_path, tmp_path / "output")
    assert calls == ["1", "2", "3", "4", "base", "2"]
    (tmp_path / "extension" / "0000002_adapters.safetensors").write_text("changed")
    with pytest.raises(ValueError, match="checkpoint mismatch"):
        compare.evaluate(None, tmp_path, tmp_path / "retry")
    assert len(calls) == 6


def test_paired_scores_distinguish_loss_of_a_correct_answer():
    from evals.selector.replay import paired

    assert paired([ASK, HOLD, ASK, HOLD], [2, 0, 0, 1], [2, None, 2, 1]) == {
        "both_correct": 1, "corrected": 1, "regressed": 1, "both_wrong": 1,
    }
