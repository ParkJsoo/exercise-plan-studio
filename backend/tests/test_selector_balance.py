from collections import Counter
import json

import pytest

from evals.selector.analysis import report
from evals.selector.balance import fixtures, rebalance
from evals.selector.task import HERE, validate


def test_controlled_sampling_keeps_the_split_and_all_active_requests():
    splits = fixtures()
    before = splits["train"]
    after = rebalance(before)
    validate({**splits, "train": after})
    assert after[:84] == before[:84]
    assert len(before) == len(after) == 196
    assert len(set(r.family for r in splits["fresh"])) == len(splits["fresh"]) == 32
    for a, b in zip(before, after, strict=True):
        assert a.family == b.family and bool(a.gold) == bool(b.gold)
        if a.gold:
            assert a.sentences[a.gold - 1] == b.sentences[b.gold - 1]
    assert [Counter((len(r.sentences), r.gold) for r in data)[3, 2]
            for data in [before, after, splits["fresh"]]] == [13, 24, 8]


def test_study_replay_validates_labels_and_provenance():
    record = json.loads((HERE / "balanced-result.json").read_text())
    scores = report(record)
    assert scores["weekly"]["regression"]["missed"] == 11
    assert scores["balanced"]["regression"]["middle_correct"] == 8
    assert scores["balanced"]["fresh"]["correct"] == 25
    assert scores["balanced"]["fresh"]["middle_correct"] == 7
    assert scores["previous"]["regression"]["correct"] == 52
    for result in scores.values():
        assert (result["regression"]["total"], result["fresh"]["total"]) == (64, 32)
    record["runs"]["balanced"]["labels"][0] = True
    with pytest.raises(ValueError, match="prediction"):
        report(record)
    record["inputs"]["fresh.json"] = "changed"
    with pytest.raises(ValueError, match="snapshot"):
        report(record)
