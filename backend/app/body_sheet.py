"""Local Korean 270S parser. Only positioned, current measurements may be offered."""
from __future__ import annotations

from dataclasses import dataclass
from datetime import date, datetime
import re
from zoneinfo import ZoneInfo

MODEL = re.compile(r"\[InBody270S\]", re.I)
STAMP = re.compile(r"(20[0-9]{2})\.([0-9]{2})\.([0-9]{2})\. *(?:[01][0-9]|2[0-3]):[0-5][0-9]")
DATE = re.compile(r"(?<!\d)(20[0-9]{2})[./-]([0-9]{1,2})[./-]([0-9]{1,2})(?!\d)")
# The upper (Korean) baseline has scale ticks. Use only the lower measurement line.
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


def positioned(lines: list[dict]) -> list[Cell]:
    cells = []
    for line in lines:
        x, y, w, h = line["region"]
        if line["page"] != 1 or not (0 <= x < x + w <= 1 and 0 <= y < y + h <= 1):
            raise ValueError("position")
        cells.append(Cell(line["text"].strip(), x, y, w, h))
    return cells


def slot(cells, left, right, centre, tolerance):
    return [c for c in cells if left <= c.x < right and abs(c.cy - centre) <= tolerance]


def single(cells, *bounds):
    hits = slot(cells, *bounds)
    return hits[0] if len(hits) == 1 else None


def region(*cells: Cell) -> list[float]:
    x, y = min(c.x for c in cells), min(c.y for c in cells)
    return [x, y, max(c.x + c.w for c in cells) - x, max(c.y + c.h for c in cells) - y]


def isolated(cells: list[Cell], value: Cell, left: float, right: float) -> bool:
    # A sign, range or conflicting unit can overlap just outside the centre tolerance.
    right = max(right, value.x + value.w + .016)
    for other in cells:
        if other is value or not left <= other.x < right:
            continue
        overlap = min(value.y + value.h, other.y + other.h) - max(value.y, other.y)
        if overlap >= min(value.h, other.h) / 2:
            return False
    return True


def multiple(hits):
    return "conflict" if len({c.text for c in hits}) > 1 else "duplicate"


def candidate(raw, unit, source, *cells):
    if float(raw) <= 0 or (unit == "%" and float(raw) > 100):
        return "invalid"
    return dict(status="candidate", raw=raw, unit=unit, source=source, region=region(*cells))


@dataclass(frozen=True)
class Partial:
    # Retain a legible number for comparison only. Never serialize it as a candidate.
    raw: str
    issue: str = "missing"


def height(cells, source):
    labels = slot(cells, .195, .29, .071, .007)
    hits = slot(cells, .195, .30, .089, .007)
    for group in (labels, hits):
        if len(group) > 1:
            return multiple(group)
    if labels and labels[0].text != "신장":
        return "conflict"
    if not hits:
        return "missing"
    value = hits[0]
    if value.x + value.w >= .30 or not isolated(cells, value, .195, .30):
        return "unreadable"
    match = re.fullmatch(r"([0-9]{2,3}(?:\.[0-9])?) *(cm|in)", value.text, re.I)
    if not match:
        return "unreadable"
    if match[2].lower() != "cm":
        return "unit"
    if not labels:
        return Partial(match[1])
    return candidate(match[1], "cm", source, labels[0], value)


def graph_row(cells, source, row):
    y, metric, label, english, unit = row
    if metric == "fatPercent":
        heading = single(cells, .015, .10, .451, .008)
        valid = heading and heading.text.startswith("비만분석")
    else:
        heading = single(cells, .015, .10, .296, .008)
        valid = heading and re.match(r"골격근[·•]지방분석", heading.text)
    korean = slot(cells, .015, .10, y - .012, .004)
    lower = slot(cells, .015, .10, y, .004)
    units = slot(cells, .10, .15, y - .006, .010)
    numbers = slot(cells, .15, .64, y, .007)
    if not valid:
        if source == "focused" and not (heading or korean or lower or units or numbers):
            return "missing"
        return "unreadable"
    for group in (korean, lower, units, numbers):
        if len(group) > 1:
            return multiple(group)
    if korean and korean[0].text != label:
        return "conflict"
    if units and units[0].text.lower() != f"({unit})":
        return "unit"
    name = lower[0].text if lower else ""
    merged = re.fullmatch(r"(.+) \(([^()]*)\)", name)
    if merged:
        if merged[2].lower() != unit:
            return "unit"
        if units:
            return "duplicate"
        name = merged[1]
    elif lower and not units:
        return "unit"
    damaged = name and name.lower() != english.lower()
    if damaged and not (metric == "skeletalMuscle" and korean
                        and re.fullmatch(r"S[a-z]{4,8} Muscle M[a-z]{2,4}", name)):
        return "unreadable"
    if not numbers:
        return "unreadable" if damaged else "missing"
    number = numbers[0]
    if not (re.fullmatch(r"[0-9]{1,3}\.[0-9]", number.text)
            and number.x + number.w <= .62 and abs(number.cy - y) <= .005
            and (not lower or abs(number.cy - lower[0].cy) <= .004)
            and (not korean or number.cy - korean[0].cy >= .008)
            and isolated(cells, number, .15, .64)):
        return "unreadable"
    if damaged:
        return Partial(number.text, "unreadable")
    if not lower or not korean:
        return Partial(number.text)
    return candidate(number.text, unit, source, korean[0], lower[0], *units, number)


def reconcile(primary, extra, cells, zoom, row):
    """Compare both directions. A missing label cannot erase contrary evidence."""
    if isinstance(primary, dict) and isinstance(extra, dict):
        return primary if primary["raw"] == extra["raw"] else "conflict"
    if not isinstance(primary, dict) and not isinstance(extra, dict):
        if isinstance(primary, Partial) and isinstance(extra, Partial) and primary.raw != extra.raw:
            return "conflict"
        return extra if primary == "missing" or isinstance(primary, Partial) else primary

    if isinstance(primary, dict):
        complete, incomplete, source, other = primary, extra, cells, zoom
    else:
        complete, incomplete, source, other = extra, primary, zoom, cells
    if isinstance(incomplete, Partial):
        if incomplete.raw != complete["raw"]:
            return "conflict"
    elif incomplete != "missing":
        return incomplete
    if row:
        # Check fragments displaced from one baseline but overlapping the other.
        bounds = (.15, .64, row[0], .007)
        number = single(source, *bounds)
        hits = slot(other, *bounds)
        if not isolated([c for c in other if c not in hits], number, .15, .64):
            return "unreadable"
    return complete


def header(cells):
    markers = [c for c in cells if MODEL.fullmatch(c.text)]
    model = single(cells, .45, .62, .05, .008)
    label = single(cells, .44, .62, .071, .007)
    stamps = slot(cells, .44, .62, .089, .007)
    if len(markers) != 1 or model != markers[0] or not label or label.text != "검사일시":
        return "layout"
    if len(stamps) > 1:
        return "date_conflict"
    if not stamps:
        return "layout" if any(STAMP.fullmatch(c.text) for c in cells) else "date_missing"
    stamp = stamps[0]
    if not STAMP.fullmatch(stamp.text):
        return "date_invalid"
    return stamp


def candidate_values(lines: list[dict], focused: list[dict] | None = None, *, today: date | None = None) -> dict:
    """Never fall back to free text. A lone inline result could be a history entry."""
    def manual(reason):
        return dict(layout="manual", reason=reason, confirmed=False)

    focused = focused or []
    if max(len(lines), len(focused)) > 2000:
        return manual("layout")
    try:
        cells, zoom = positioned(lines), positioned(focused)
    except (ValueError, KeyError, TypeError):
        return manual("layout")
    for c in cells + zoom:
        model = re.fullmatch(r"\[?InBody\s*([0-9]+[A-Z]*)\]?", c.text, re.I)
        if (model and model[1].upper() != "270S") or re.fullmatch(r"써멀(?: 출력)?|thermal", c.text, re.I):
            return manual("unsupported")
    stamp = header(cells)
    if isinstance(stamp, str):
        return manual(stamp)
    try:
        day = date.fromisoformat(stamp.text[:10].replace(".", "-"))
    except ValueError:
        return manual("date_invalid")
    if day > (today or datetime.now(ZoneInfo("Asia/Seoul")).date()):
        return manual("date_future")
    for c in cells + zoom:
        for match in DATE.finditer(c.text):
            if tuple(map(int, match.groups())) != (day.year, day.month, day.day):
                return manual("date_conflict")
            time = re.match(r"\.? *(\d{2}:\d{2})", c.text[match.end():])
            if time and time[1] != stamp.text[-5:]:
                return manual("date_conflict")
    other = header(zoom)
    if zoom and other in ("date_conflict", "date_invalid"):
        return manual(other)
    items = {}
    for row in (None, *GRAPH_ROWS):
        metric = row[1] if row else "height"
        first = graph_row(cells, "full", row) if row else height(cells, "full")
        # A partial header can veto a conflicting value on the same page,
        # but only a matching full header may supply a missing measurement.
        if isinstance(other, Cell) or (zoom and isinstance(first, dict)):
            second = graph_row(zoom, "focused", row) if row else height(zoom, "focused")
            first = reconcile(first, second, cells, zoom, row)
        if isinstance(first, Partial):
            first = first.issue
        items[metric] = first if isinstance(first, dict) else dict(status=first)
    return dict(layout="ko-270s", confirmed=False, stamp=stamp.text, region=region(stamp), items=items)
