"""Conservative extraction for the Korean InBody270S full-page graph layout."""
from __future__ import annotations

from dataclasses import dataclass
import re

MODEL = re.compile(r"\[InBody270S\]", re.I)
STAMP = re.compile(r"(20[0-9]{2})\.([0-9]{2})\.([0-9]{2})\.\s*(?:[01][0-9]|2[0-3]):[0-5][0-9]")
# Centres of the lower (English label / measurement) lines, in page fractions.
# The upper lines contain the Korean label and *scale ticks*, also decimals.
GRAPH_ROWS = (
    (0.344, "weight", "체중", "Weight", "kg"),
    (0.374, "skeletalMuscle", "골격근량", "Skeletal Muscle Mass", "kg"),
    (0.403, "fatMass", "체지방량", "Body Fat Mass", "kg"),
    (0.526, "fatPercent", "체지방률", "Percent Body Fat", "%"),
)


@dataclass(frozen=True)
class Cell:
    text: str
    x: float
    y: float
    w: float
    h: float

    @property
    def cy(self) -> float:
        return self.y + self.h / 2


def positioned(lines: list[dict]):
    for line in lines:
        region = line.get("region", [])
        if len(region) != 4 or line.get("page", 1) != 1:
            continue
        x, y, w, h = region
        if 0 <= x < x + w <= 1 and 0 <= y < y + h <= 1:
            yield Cell(line["text"].strip(), x, y, w, h)


def single(cells: list[Cell], left: float, right: float, centre: float, tolerance: float) -> Cell | None:
    """Require one token in the slot, including unexpected text in the count."""
    hits = [c for c in cells if left <= c.x < right and abs(c.cy - centre) <= tolerance]
    return hits[0] if len(hits) == 1 else None


def candidate(metric: str, label: str, value: str, unit: str, *cells: Cell) -> dict:
    left, top = min(c.x for c in cells), min(c.y for c in cells)
    right, bottom = max(c.x + c.w for c in cells), max(c.y + c.h for c in cells)
    return {"metric": metric, "label": label, "value": float(value), "unit": unit, "page": 1,
            "region": [round(v, 4) for v in (left, top, right - left, bottom - top)],
            "reading": " ".join(c.text for c in cells)}


def isolated(cells: list[Cell], value: Cell, left: float, right: float) -> bool:
    # An OCR engine can put a range, sign or conflicting unit into its own
    # token just outside the centre tolerance. Check actual vertical overlap.
    right = max(right, value.x + value.w + .016)
    for other in cells:
        if other is value or not left <= other.x < right:
            continue
        overlap = min(value.y + value.h, other.y + other.h) - max(value.y, other.y)
        if overlap >= min(value.h, other.h) / 2:
            return False
    return True


def has_section(cells: list[Cell], metric: str) -> bool:
    if metric == "fatPercent":
        heading = single(cells, .015, .10, .451, .008)
        return bool(heading and heading.text.startswith("비만분석"))
    heading = single(cells, .015, .10, .296, .008)
    return bool(heading and re.match(r"골격근.지방분석", heading.text))


def compatible_row(cells: list[Cell], y: float, label: str, english: str, unit: str, number: Cell) -> bool:
    """Reject disagreement, duplicate tokens and fragments in a missing row."""
    slots = (
        (.015, .10, y - .012, .005, {label}),
        (.015, .10, y, .005, {english.lower(), f"{english.lower()} ({unit})"}),
        (.10, .15, y - .006, .011, {f"({unit})"}),
    )
    for left, right, centre, tolerance, allowed in slots:
        hits = [c for c in cells if left <= c.x < right and abs(c.cy - centre) <= tolerance]
        if len(hits) > 1 or (hits and hits[0].text.lower() not in allowed):
            return False
    # Vision may shift a token between passes. Check both the expected
    # baseline and overlap with the actual second-pass number box.
    hits = [c for c in cells if .15 <= c.x < .64 and abs(c.cy - y) <= .007]
    if hits and (len(hits) != 1 or hits[0].text != number.text):
        return False
    if hits and not isolated(cells, hits[0], .15, .64):
        return False
    return isolated([c for c in cells if c not in hits], number, .15, .64)


def graph_candidates(
    lines: list[dict], dates: set[str], focused: list[dict] | None = None,
) -> tuple[list[dict], set[str]] | None:
    """None selects the ordinary line reader. A marked sheet must never fall
    back to arbitrary rows, especially its history and weight-control sections.
    """
    texts = [str(line.get("text", "")).strip() for line in lines]
    markers = [text for text in texts if MODEL.fullmatch(text)]
    # Without a trustworthy header, a lone date may be from the history.
    # Keep multiple dates only for the existing mixed-date warning.
    manual = ([], dates if len(dates) > 1 else set())
    if not markers:
        if any(re.fullmatch(r"(?:신체변화\s*)?Body Composition History|신체변화", t, re.I) for t in texts):
            return manual
        section = any(re.match(r"골격근.지방분석|비만분석|신체변화", t, re.I)
                      for t in texts)
        if section:
            labels = {"bmi"}
            for _, _, ko, en, _ in GRAPH_ROWS:
                labels.update((ko, en.lower()))
            if any(re.sub(r"\s*\([^()]*\)$", "", t.lower()) in labels for t in texts):
                return manual
        return None
    if len(markers) != 1 or len(dates) != 1 or any(line.get("page", 1) != 1 for line in lines):
        return manual
    cells = list(positioned(lines))
    model = single(cells, .45, .62, .05, .008)
    date_label = single(cells, .44, .62, .071, .007)
    stamp = single(cells, .44, .62, .089, .007)
    parsed = stamp and STAMP.fullmatch(stamp.text)
    if not (model and MODEL.fullmatch(model.text) and date_label and date_label.text == "검사일시"
            and parsed and "-".join(parsed.groups()) in dates):
        return manual

    result = []
    height_label = single(cells, .195, .29, .071, .007)
    height = single(cells, .195, .29, .089, .007)
    cm = height and re.fullmatch(r"([0-9]{2,3}(?:\.[0-9])?)\s*cm", height.text, re.I)
    if (height_label and height_label.text == "신장" and cm and height.x + height.w < .30
            and isolated(cells, height, .195, .30)):
        result.append(candidate("height", "키", cm[1], "cm", height_label, height))

    for y, metric, label, english, unit in GRAPH_ROWS:
        if not has_section(cells, metric):
            continue
        ko = single(cells, .015, .10, y - .012, .004)
        en = single(cells, .015, .10, y, .004)
        if not (ko and ko.text == label and en):
            continue
        units = [c for c in cells if .10 <= c.x < .15 and abs(c.cy - (y - .006)) <= .010]
        if not units and en.text.lower() == f"{english} ({unit})".lower():
            measure = en
        elif en.text == english and len(units) == 1 and units[0].text.lower() == f"({unit})":
            measure = units[0]
        else:
            continue
        number = single(cells, .15, .62, y, .005)
        if not (number and re.fullmatch(r"[0-9]{1,3}\.[0-9]", number.text)
                and number.x + number.w <= .62 and abs(number.cy - en.cy) <= .004
                and number.cy - ko.cy >= .008 and isolated(cells, number, .15, .62)):
            continue
        result.append(candidate(metric, label, number.text, unit, ko, measure, number))
    if focused:
        extra = list(positioned(focused))
        other_stamp = single(extra, .44, .62, .089, .007)
        if other_stamp and other_stamp.text == stamp.text:
            retry = graph_candidates(focused, dates)
            if retry:
                supplement(result, retry[0], cells, extra)
    return result, dates


def supplement(result: list[dict], retry: list[dict], cells: list[Cell], extra: list[Cell]) -> None:
    """Accept a whole independently parsed graph row. Never splice its cells."""
    first = {item["metric"]: item for item in result}
    second = {item["metric"]: item for item in retry}
    for metric in first.keys() & second.keys():
        if first[metric]["value"] != second[metric]["value"]:
            result.remove(first[metric])
    for y, metric, label, english, unit in GRAPH_ROWS:
        if metric in first or metric not in second or not has_section(cells, metric):
            continue
        number = single(extra, .15, .62, y, .005)
        if number and compatible_row(cells, y, label, english, unit, number):
            result.append(second[metric])
