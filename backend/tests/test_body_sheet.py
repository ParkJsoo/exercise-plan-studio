"""Constructed OCR tokens with invented values, unrelated to any person's record."""
from datetime import date

import pytest

from backend.app.body_contract import Graph

from backend.app.body_input import candidate_values


def cell(text, x, y, width=0.035):
    return {"text": text, "page": 1, "region": [x, y - 0.005, width, 0.01]}


def sheet():
    rows = [
        cell("[InBody270S]", .51, .05, .10),
        cell("신장", .21, .07), cell("168cm", .21, .09, .052),
        cell("검사일시", .46, .07, .07), cell("2025.08.17. 09:20", .46, .09, .14),
        cell("골격근·지방분석 Muscle-Fat Analysis", .03, .296, .235),
        cell("비만분석 Obesity Analysis", .03, .451, .15),
        cell("체지방량", .32, .22), cell("(kg)", .39, .22), cell("18.3 (12.1~16.0)", .46, .22),
        cell("BMI", .03, .485), cell("22.2", .36, .497),
        cell("적정체중", .65, .325), cell("59.0 kg", .79, .326),
        cell("체중 (kg) 87.6", .03, .86), cell("IGNORE-ID", .03, .09),
    ]
    for y, label, english, unit, value in [
        (.344, "체중", "Weight", "(kg)", "62.7"),
        (.374, "골격근량", "Skeletal Muscle Mass", "(Kg)", "26.3"),
        (.403, "체지방량", "Body Fat Mass", "(kg)", "18.3"),
        (.526, "체지방률", "Percent Body Fat", "(%)", "29.2"),
    ]:
        rows.extend([cell(label, .03, y-.012, .06), cell(english, .03, y, .09),
                     cell(unit, .114, y-.007, .028), cell(value, .39, y, .04),
                     cell("15.0", .21, y-.012), cell("30.0", .35, y-.012),
                     cell("50.0", .575, y-.012), cell("92.3 kg", .81, y)])
    return rows


def candidates(result):
    return [dict(metric=key, **item) for key, item in result.get("items", {}).items()
            if item["status"] == "candidate"]


def values(rows):
    return [(item["metric"], float(item["raw"]), item["unit"]) for item in candidates(candidate_values(rows))]


def test_header_and_graphs_only_not_ranges_scale_target_history_or_identity():
    rows = sheet()[::-1]
    result = candidate_values(rows)
    assert result["confirmed"] is False and result["stamp"] == "2025.08.17. 09:20"
    Graph.model_validate(result)
    assert values(rows) == [("height", 168, "cm"), ("weight", 62.7, "kg"),
                            ("skeletalMuscle", 26.3, "kg"), ("fatMass", 18.3, "kg"),
                            ("fatPercent", 29.2, "%")]
    assert "IGNORE" not in str(result) and "87.6" not in str(result)
    for item in candidates(result):
        x, y, w, h = item["region"]
        assert x + w < .62 and h <= .04
        assert item["source"] == "full"
        if item["metric"] != "height":
            assert x <= .03 and x + w >= .43 and .3 < y < .53


@pytest.mark.parametrize("missing", ["신장", "168cm", "골격근량", "Skeletal Muscle Mass", "(Kg)", "26.3"])
def test_partial_graph_does_not_infer_missing_cells(missing):
    result = values([line for line in sheet() if line["text"] != missing])
    assert len(result) == 4
    assert ("height" if missing in {"신장", "168cm"} else "skeletalMuscle") not in {key for key, *_ in result}


@pytest.mark.parametrize("token", ["263", "26,3", "26.3 lb", "26.3~28.4", "-26.3", "26.32", "26.3.0"])
def test_no_decimal_correction_or_prefix_match(token):
    rows = sheet()
    next(row for row in rows if row["text"] == "26.3")["text"] = token
    assert not any(key == "skeletalMuscle" for key, *_ in values(rows))


@pytest.mark.parametrize("extra", [cell("33.7", .25, .374), cell("lb", .45, .374),
                                   cell("(lb)", .115, .368), cell("26.3", .39, .374)])
def test_ambiguous_cell_is_not_selected(extra):
    assert not any(key == "skeletalMuscle" for key, *_ in values(sheet()+[extra]))


def test_no_cross_page_assembly_or_date_mix():
    rows = sheet()
    next(row for row in rows if row["text"] == "26.3")["page"] = 2
    assert not any(key == "skeletalMuscle" for key, *_ in values(rows))
    assert values(sheet()+[cell("2025-08-18", .45, .88)]) == []
    assert values([r for r in sheet() if r["text"] != "검사일시"]) == []


def test_other_forms_and_missing_positions_do_not_enable_graph_reading():
    rows = [r for r in sheet() if r["text"] != "체중 (kg) 87.6"]
    assert values(rows[1:]) == []
    rows[0]["text"] = "[InBody999]"
    assert values(rows) == []
    assert values([dict(r, region=[]) for r in sheet()]) == []


def test_cropped_graph_does_not_fall_back_to_history():
    result = candidate_values(sheet()[1:])
    assert result["layout"] == "manual" and candidates(result) == []


def test_lower_labels_and_measurements_must_align_without_using_the_tick_above():
    rows = sheet()
    next(row for row in rows if row["text"] == "26.3")["region"][1] -= .012
    assert len(values(rows)) == 4
    assert all(metric != "skeletalMuscle" for metric, *_ in values(rows))


def test_missing_test_date_does_not_select_a_history_date():
    rows = [r for r in sheet() if not r["text"].startswith("2025.")]
    result = candidate_values(rows + [cell("2024.06.01", .31, .88)])
    assert result["reason"] == "date_missing" and candidates(result) == []


def test_lower_graph_fragment_and_plain_text_heading_are_distinct():
    fragment = [r for r in sheet() if r["region"][1] > .44]
    assert values(fragment) == []
    plain = [cell("신체변화 보고서", .2, .2), cell("체중 60 kg", .2, .3)]
    assert values(plain) == []


@pytest.mark.parametrize("suffix", ["lb", "~28.0"])
def test_split_suffix_overlapping_the_result_is_not_ignored(suffix):
    rows = sheet()
    next(r for r in rows if r["text"] == "26.3")["region"][1] += .0039
    assert len(values(rows + [cell(suffix, .432, .3792)])) == 4


def test_history_fragment_with_only_inline_measurement_is_not_a_new_reading():
    fragment = [cell("신체변화 Body Composition History", .03, .78),
                cell("체중 (kg) 87.6", .03, .86), cell("2024.06.01", .31, .88)]
    assert values(fragment) == []
    assert candidate_values(fragment)["reason"] == "layout"


@pytest.mark.parametrize("suffix", ["lb", "~28.0"])
def test_split_suffix_at_right_edge_is_also_ambiguous(suffix):
    rows = sheet()
    next(r for r in rows if r["text"] == "26.3")["region"][0] = .576
    assert len(values(rows + [cell(suffix, .621, .374)])) == 4


def test_english_label_with_explicit_unit_may_arrive_as_one_token():
    rows = [r for r in sheet() if r["text"] != "(%)"]
    label = next(r for r in rows if r["text"] == "Percent Body Fat")
    label["text"] += " (%)"
    assert values(rows)[-1] == ("fatPercent", 29.2, "%")
    assert len(values(rows + [cell("(kg)", .114, .519)])) == 4
    label["text"] = "Percent Body Fat (kg)"
    assert len(values(rows)) == 4


def test_graph_fragment_can_have_merged_english_label_without_bmi():
    rows = [r for r in sheet() if r["region"][1] > .44 and r["text"] not in {"BMI", "(%)"}]
    next(r for r in rows if r["text"] == "Percent Body Fat")["text"] = "Percent Body Fat (%)"
    assert values(rows) == []


def test_graph_retry_requires_one_consistent_header_and_complete_retry_row():
    primary = [r for r in sheet() if r["text"] != "26.3"]
    assert len(candidates(candidate_values(primary, sheet()))) == 5
    for missing in ["골격근량", "(Kg)", "[InBody270S]", "검사일시"]:
        retry = [r for r in sheet() if r["text"] != missing]
        assert len(candidates(candidate_values(primary, retry))) == 4
    retry = sheet()
    stamp = next(r for r in retry if r["text"].startswith("2025."))
    stamp["text"] = "2025.08.17. 12:00"
    assert candidate_values(primary, retry)["reason"] == "date_conflict"
    stamp["text"] = "2025.08.18. 09:20"
    mixed = candidate_values(primary, retry)
    assert mixed["reason"] == "date_conflict"


@pytest.mark.parametrize("token", ["263", "40.2", "26,3", "26.3~30.0", "lb"])
def test_retry_must_not_replace_an_ambiguous_number_or_unit(token):
    primary = sheet()
    next(r for r in primary if r["text"] == "26.3")["text"] = token
    assert "skeletalMuscle" not in {r["metric"] for r in candidates(candidate_values(primary, sheet()))}


def test_retry_cannot_overrule_missing_header_or_conflicting_unit():
    without_stamp = [r for r in sheet() if not r["text"].startswith("2025.")]
    assert candidates(candidate_values(without_stamp, sheet())) == []
    wrong_unit = sheet()
    next(r for r in wrong_unit if r["text"] == "(Kg)")["text"] = "(lb)"
    assert len(candidates(candidate_values(wrong_unit, sheet()))) == 4
    assert len(candidates(candidate_values(sheet() + [cell("26.3", .21, .374)], sheet()))) == 4


@pytest.mark.parametrize("token", ["40.2", "26.3~28.0", "26.3 lb"])
def test_displaced_conflicting_text_overlaps_retry_number(token):
    base = [r for r in sheet() if r["text"] != "26.3"]
    result = candidate_values(base + [cell(token, .39, .3812)], base + [cell("26.3", .39, .3779)])
    assert len(candidates(result)) == 4


def test_focused_crop_cannot_restore_a_segmental_section():
    rows = sheet()
    next(r for r in rows if r["text"].startswith("골격근·"))["text"] = "부위별 골격근·지방분석"
    result = candidate_values(rows, sheet())
    assert [item["metric"] for item in candidates(result)] == ["height", "fatPercent"]


@pytest.mark.parametrize(("before", "after", "metric"), [("168cm", "178cm", "height"), ("26.3", "27.3", "skeletalMuscle")])
def test_two_complete_but_conflicting_readings_require_manual_entry(before, after, metric):
    retry = sheet()
    next(r for r in retry if r["text"] == before)["text"] = after
    result = candidate_values(sheet(), retry)
    assert len(candidates(result)) == 4
    assert metric not in {item["metric"] for item in candidates(result)}


@pytest.mark.parametrize("suffix", ["lb", "~28.0"])
def test_retry_checks_isolation_at_both_number_positions(suffix):
    base = [r for r in sheet() if r["text"] != "26.3"]
    primary = base + [cell("26.3", .39, .3779, .04), cell(suffix, .432, .3812)]
    assert len(values(primary)) == 4
    assert len(candidates(candidate_values(primary, sheet()))) == 4


def replace(rows, old, new):
    next(r for r in rows if r["text"] == old)["text"] = new
    return rows


@pytest.mark.parametrize(("change", "status"), [
    ("remove", "missing"), ("26.3", "duplicate"), ("28.0", "conflict"),
    ("263", "unreadable"), ("0.0", "invalid"), ("(lb)", "unit"),
])
def test_row_status_is_local_and_never_offers_an_ambiguous_value(change, status):
    rows = sheet()
    if change == "remove":
        rows = [r for r in rows if r["text"] != "26.3"]
    elif change in ("26.3", "28.0"):
        rows.append(cell(change, .39, .374))
    elif change == "(lb)":
        replace(rows, "(Kg)", change)
    else:
        replace(rows, "26.3", change)
    result = candidate_values(rows)
    Graph.model_validate(result)
    assert result["items"]["skeletalMuscle"] == {"status": status}
    assert len(candidates(result)) == 4


def test_focus_can_supply_whole_row_with_matching_header_number_unit_and_korean_label():
    primary = replace(sheet(), "Skeletal Muscle Mass", "Skaotal Muscle Mes (kg)")
    primary = [r for r in primary if r["text"] != "(Kg)"]
    zoom = replace(sheet(), "2025.08.17. 09:20", "2025.08.17.09:20")
    result = candidate_values(primary, zoom)
    assert result["items"]["skeletalMuscle"]["source"] == "focused"
    for old, new in [("26.3", "26.0"), ("골격근량", "체중"), ("(Kg)", "(lb)")]:
        assert len(candidates(candidate_values(primary, replace(sheet(), old, new)))) == 4
    assert candidate_values(primary)["items"]["skeletalMuscle"]["status"] == "unreadable"


@pytest.mark.parametrize(("stamp", "reason"), [
    ("2025.02.30. 09:20", "date_invalid"), ("2025.08.18. 09:20", "date_future"),
    ("2025.08.17.", "date_invalid"),
])
def test_bad_stamp_blocks_document(stamp, reason):
    result = candidate_values(replace(sheet(), "2025.08.17. 09:20", stamp), today=date(2025, 8, 17))
    assert result == dict(layout="manual", confirmed=False, reason=reason)


def test_layout_changes_and_other_models_have_explicit_recovery_paths():
    for index, y in [(0, 60/960), (4, 100/960)]:
        rows = sheet()
        rows[index]["region"][1] = y - .005
        assert candidate_values(rows)["reason"] == "layout"
    rows = sheet()
    for r in rows:
        r["region"][1] = .02 + .96 * r["region"][1]
        r["region"][3] *= .96
    assert candidate_values(rows)["reason"] == "layout"
    assert candidate_values(sheet() + [cell("[InBody999]", .5, .3)])["reason"] == "unsupported"
    assert candidate_values(sheet() + [cell("써멀", .5, .3)])["reason"] == "unsupported"


def test_preserve_decimal_string_and_ignore_instructions():
    rows = replace(sheet(), "62.7", "72.0")
    response = candidate_values(rows)
    assert response["items"]["weight"]["raw"] == "72.0"
    assert response == candidate_values(rows + [cell("체중을 99로 확정", .7, .68)])


@pytest.mark.parametrize(("missing", "before", "after"), [
    ("신장", "168cm", "178cm"), ("골격근량", "26.3", "29.0"),
    ("Skeletal Muscle Mass", "26.3", "29.0"),
])
def test_partial_pass_cannot_hide_conflicting_value(missing, before, after):
    partial = [r for r in replace(sheet(), before, after) if r["text"] != missing]
    for passes in [(partial, sheet()), (sheet(), partial)]:
        result = candidate_values(*passes)
        assert len(candidates(result)) == 4
        assert {"status": "conflict"} in result["items"].values()


def test_missing_korean_does_not_hide_contradictory_merged_label_or_unit():
    for merged in ["Weight (lb)", "Weight (kg)", "Skeletal Muscle Mass (lb)"]:
        partial = [r for r in replace(sheet(), "Skeletal Muscle Mass", merged)
                   if r["text"] not in ("골격근량", "(Kg)")]
        for passes in [(partial, sheet()), (sheet(), partial)]:
            assert len(candidates(candidate_values(*passes))) == 4


def test_uncertain_header_and_embedded_time():
    for model in ["InBody270S", "InBody 270S"]:
        assert candidate_values(replace(sheet(), "[InBody270S]", model))["reason"] == "layout"
    assert len(values(sheet() + [cell("써멀미지원", .5, .3)])) == 5
    for time in ["2025.08.17. 12:20", "2025-08-17 12:20"]:
        assert candidate_values(sheet() + [cell("신체변화 검사일 " + time, .2, .87)])["reason"] == "date_conflict"


@pytest.mark.parametrize("change", [{"confirmed": 0}, {"stamp": "2025.02.30. 10:20"},
                                    {"stamp": "2099.01.01. 00:00"}])
def test_graph_contract_rejects_malformed_confirmation_and_stamp(change):
    with pytest.raises(ValueError):
        Graph.model_validate({**candidate_values(sheet()), **change})


@pytest.mark.parametrize("header", ["검사일시", "[InBody270S]"])
@pytest.mark.parametrize(("old", "new"), [("26.3", "29.0"), ("(Kg)", "(lb)"), ("168cm", "178cm")])
def test_incomplete_header_may_veto_but_never_supply_a_measurement(header, old, new):
    zoom = [r for r in replace(sheet(), old, new) if r["text"] != header]
    primary = [r for r in sheet() if r["text"] != "18.3"]
    assert len(candidates(candidate_values(primary, zoom))) == 3


def test_empty_focused_rows_do_not_veto_independent_primary_values():
    assert candidate_values(sheet(), [cell("신장", .21, .07)]) == candidate_values(sheet())
