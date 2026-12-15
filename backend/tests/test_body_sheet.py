"""Constructed OCR tokens with invented values, unrelated to any person's record."""
import pytest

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


def values(rows):
    return [(item["metric"], item["value"], item["unit"]) for item in candidate_values(rows)["candidates"]]


def test_header_and_graphs_only_not_ranges_scale_target_history_or_identity():
    rows = sheet()[::-1]
    result = candidate_values(rows)
    assert result["confirmed"] is False and result["dates"] == ["2025-08-17"]
    assert values(rows) == [("height", 168, "cm"), ("weight", 62.7, "kg"),
                            ("skeletalMuscle", 26.3, "kg"), ("fatMass", 18.3, "kg"),
                            ("fatPercent", 29.2, "%")]
    assert "IGNORE" not in str(result) and "87.6" not in str(result)
    for item in result["candidates"]:
        x, y, w, h = item["region"]
        assert item["page"] == 1 and x + w < .62 and h <= .04
        assert item["unit"] in item["reading"].lower()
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
    assert result["layout"] == "graph" and result["candidates"] == []


def test_lower_labels_and_measurements_must_align_without_using_the_tick_above():
    rows = sheet()
    next(row for row in rows if row["text"] == "26.3")["region"][1] -= .012
    assert len(values(rows)) == 4
    assert all(metric != "skeletalMuscle" for metric, *_ in values(rows))


def test_missing_test_date_does_not_select_a_history_date():
    rows = [r for r in sheet() if not r["text"].startswith("2025.")]
    result = candidate_values(rows + [cell("2024.06.01", .31, .88)])
    assert result["dates"] == [] and result["candidates"] == []


def test_lower_graph_fragment_and_plain_text_heading_are_distinct():
    fragment = [r for r in sheet() if r["region"][1] > .44]
    assert values(fragment) == []
    plain = [cell("신체변화 보고서", .2, .2), cell("체중 60 kg", .2, .3)]
    assert values(plain) == [("weight", 60, "kg")]


@pytest.mark.parametrize("suffix", ["lb", "~28.0"])
def test_split_suffix_overlapping_the_result_is_not_ignored(suffix):
    rows = sheet()
    next(r for r in rows if r["text"] == "26.3")["region"][1] += .0039
    assert len(values(rows + [cell(suffix, .432, .3792)])) == 4


def test_history_fragment_with_only_inline_measurement_is_not_a_new_reading():
    fragment = [cell("신체변화 Body Composition History", .03, .78),
                cell("체중 (kg) 87.6", .03, .86), cell("2024.06.01", .31, .88)]
    assert values(fragment) == []
    assert candidate_values(fragment)["dates"] == []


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
    assert len(candidate_values(primary, sheet())["candidates"]) == 5
    for missing in ["골격근량", "(Kg)", "[InBody270S]", "검사일시"]:
        retry = [r for r in sheet() if r["text"] != missing]
        assert len(candidate_values(primary, retry)["candidates"]) == 4
    retry = sheet()
    stamp = next(r for r in retry if r["text"].startswith("2025."))
    stamp["text"] = "2025.08.17. 12:00"
    assert len(candidate_values(primary, retry)["candidates"]) == 4
    stamp["text"] = "2025.08.18. 09:20"
    mixed = candidate_values(primary, retry)
    assert mixed["candidates"] == [] and len(mixed["dates"]) == 2


@pytest.mark.parametrize("token", ["263", "40.2", "26,3", "26.3~30.0", "lb"])
def test_retry_must_not_replace_an_ambiguous_number_or_unit(token):
    primary = sheet()
    next(r for r in primary if r["text"] == "26.3")["text"] = token
    assert "skeletalMuscle" not in {r["metric"] for r in candidate_values(primary, sheet())["candidates"]}


def test_retry_cannot_overrule_missing_header_or_conflicting_unit():
    without_stamp = [r for r in sheet() if not r["text"].startswith("2025.")]
    assert candidate_values(without_stamp, sheet())["candidates"] == []
    wrong_unit = sheet()
    next(r for r in wrong_unit if r["text"] == "(Kg)")["text"] = "(lb)"
    assert len(candidate_values(wrong_unit, sheet())["candidates"]) == 4
    assert len(candidate_values(sheet() + [cell("26.3", .21, .374)], sheet())["candidates"]) == 4


@pytest.mark.parametrize("token", ["40.2", "26.3~28.0", "26.3 lb"])
def test_displaced_conflicting_text_overlaps_retry_number(token):
    base = [r for r in sheet() if r["text"] != "26.3"]
    result = candidate_values(base + [cell(token, .39, .3812)], base + [cell("26.3", .39, .3779)])
    assert len(result["candidates"]) == 4


def test_focused_crop_cannot_restore_a_segmental_section():
    rows = sheet()
    next(r for r in rows if r["text"].startswith("골격근·"))["text"] = "부위별 골격근·지방분석"
    result = candidate_values(rows, sheet())
    assert [item["metric"] for item in result["candidates"]] == ["height", "fatPercent"]


@pytest.mark.parametrize(("before", "after", "metric"), [("168cm", "178cm", "height"), ("26.3", "27.3", "skeletalMuscle")])
def test_two_complete_but_conflicting_readings_require_manual_entry(before, after, metric):
    retry = sheet()
    next(r for r in retry if r["text"] == before)["text"] = after
    result = candidate_values(sheet(), retry)
    assert len(result["candidates"]) == 4
    assert metric not in {item["metric"] for item in result["candidates"]}


@pytest.mark.parametrize("suffix", ["lb", "~28.0"])
def test_retry_checks_isolation_at_both_number_positions(suffix):
    base = [r for r in sheet() if r["text"] != "26.3"]
    primary = base + [cell("26.3", .39, .3779, .04), cell(suffix, .432, .3812)]
    assert len(values(primary)) == 4
    assert len(candidate_values(primary, sheet())["candidates"]) == 4
