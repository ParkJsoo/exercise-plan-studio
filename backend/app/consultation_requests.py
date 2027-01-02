"""Synthetic question selection rules and the personal interview's identity check."""
import json
from pathlib import Path
import re
import unicodedata

# Shared with the browser's identity check and offline evidence tools.
_RULES = json.loads((Path(__file__).resolve().parents[2] / 'data/consultation-requests.json').read_text())
_WITHDRAWN = re.compile('|'.join(_RULES['withdrawn']))
_REPORTED = re.compile('|'.join(_RULES['reported']))
_RECALLED = re.compile(_RULES['recalled'])
_BOUNDARY = re.compile(_RULES['boundary'])
_REQUEST = re.compile('|'.join(_RULES['request']))
_JOINED = re.compile('|'.join(_RULES['joined']))
_PREVIOUS = re.compile('|'.join(_RULES['previous']))
INTRODUCTION = re.compile(_RULES['introduction'])
_CURRENT = re.compile(_RULES['current'])
_CURRENT_ENDING = re.compile(_RULES['currentEnding'])
_EXCLUDE_HISTORY = re.compile(_RULES['excludeHistory'])
_EXCLUDE_CURRENT = re.compile(_RULES['excludeCurrent'])


def _hold(text: str) -> str | None:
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


def separate_question(text: str) -> str | None:
    """Only quote a whole request after a closed attribution or an explicit answer."""
    note = text.strip()
    if len(note) > 280 or '?' not in note or '.' not in note:
        return None
    before, _, tail = note.partition('.')
    question = tail.strip()
    if not _CURRENT.fullmatch(question) or INTRODUCTION.search(note) or _EXCLUDE_HISTORY.search(''.join(note.split())):
        return None
    history = _PREVIOUS.fullmatch(''.join(before.split()) + '.')
    if not history or (history[1] and _REQUEST.search(history[1])):
        return None
    compact = ''.join(question.split())
    if not _CURRENT_ENDING.search(compact) or _EXCLUDE_CURRENT.search(compact[:-1]) or _hold(question):
        return None
    return question


def request_hold(text: str) -> str | None:
    """Do not turn an ambiguous speaker or a second ask into a topic choice."""
    return None if separate_question(text) else _hold(text)
