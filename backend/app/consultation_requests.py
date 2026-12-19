"""Conservative veto for a draft that can represent only one current request."""
import json
from pathlib import Path
import re
import unicodedata

# The browser also checks these patterns before offering a local excerpt.
_RULES = json.loads((Path(__file__).resolve().parents[2] / 'data/consultation-requests.json').read_text())
_WITHDRAWN = re.compile('|'.join(_RULES['withdrawn']))
_REPORTED = re.compile('|'.join(_RULES['reported']))
_RECALLED = re.compile(_RULES['recalled'])
_BOUNDARY = re.compile(_RULES['boundary'])
_REQUEST = re.compile('|'.join(_RULES['request']))
_JOINED = re.compile('|'.join(_RULES['joined']))


def request_hold(text: str) -> str | None:
    """Do not turn an ambiguous speaker or a second ask into a topic choice."""
    text = unicodedata.normalize('NFKC', text)
    parts = [''.join(part.split()) for part in _BOUNDARY.split(text)]
    asks = [i for i, part in enumerate(parts) if _REQUEST.search(part) and not _RECALLED.search(part)]
    if not asks:
        return 'unclear'
    # An earlier, resolved issue can precede a separate current request.
    tail = ''.join(parts[asks[0]:])
    if _WITHDRAWN.search(tail) or _REPORTED.search(tail):
        return 'unclear'
    if len(asks) > 1 or _JOINED.search(parts[asks[0]]):
        return 'multiple'
    return None
