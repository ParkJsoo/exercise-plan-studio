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


def graph_candidates(lines: list[dict], dates: set[str]) -> tuple[list[dict], set[str]] | None:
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

    muscle = single(cells, .015, .10, .296, .008)
    obesity = single(cells, .015, .10, .451, .008)
    for y, metric, label, english, unit in GRAPH_ROWS:
        if metric == "fatPercent":
            if not obesity or not obesity.text.startswith("비만분석"):
                continue
        elif not muscle or not re.match(r"골격근.지방분석", muscle.text):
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
    return result, dates
