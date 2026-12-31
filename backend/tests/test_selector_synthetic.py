from datetime import date, timedelta

from evals.selector.synthetic import daily
from evals.selector.task import dataset, validate


def test_synthetic_cycle_is_unique_and_train_only():
    splits = dataset()
    start = date(2026, 12, 31)
    rows = [row for i in range(2288) for row in daily(start + timedelta(days=i))]
    assert len(rows) == 2288 * 4
    assert all(row.family.startswith("synth-") and len(row.memo) <= 120 for row in rows)
    assert len({row.family for row in rows}) == 16
    splits["train"].extend(rows)
    validate(splits)


def test_daily_labels_preserve_live_request_and_reject_other_asks():
    targets = set()
    for i in range(366):
        day = date(2028, 1, 1) + timedelta(days=i)
        live, withdrawn, both, changed = daily(day)
        assert daily(day) == [live, withdrawn, both, changed]
        assert live.family == withdrawn.family != both.family == changed.family
        assert withdrawn.gold == both.gold == 0
        assert live.gold in (1, 2)
        assert changed.gold in (3, 4)
        targets.update((live.gold, changed.gold))

        # The first request stays verbatim when withdrawn. The final
        # request replaces it only in the explicit correction scenario.
        assert live.sentences[:2] == withdrawn.sentences[:2]
        assert live.sentences[live.gold - 1].endswith(("?", "요."))
        assert changed.sentences[changed.gold - 3] == both.sentences[1]
        assert changed.sentences[changed.gold - 1] == both.sentences[2]
        assert changed.sentences[changed.gold - 2] not in both.sentences
    assert targets == {1, 2, 3, 4}
