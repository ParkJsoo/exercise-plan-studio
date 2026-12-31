"""Deterministic, training-only Korean contrast pairs. No input from the app."""
from datetime import date

from .task import Example

# Each subject works with either a direct question or an indirect request.
_SPORTS = (
    ("ping-pong", "탁구"), ("basketball", "농구"), ("football", "축구"), ("swim", "수영"),
    ("hike", "등산"), ("badminton", "배드민턴"), ("tennis", "테니스"), ("volleyball", "배구"),
    ("yoga", "요가"), ("pilates", "필라테스"), ("run", "달리기"), ("walk", "걷기"),
    ("rope", "줄넘기"), ("bike", "자전거"), ("archery", "양궁"), ("golf", "골프"),
)
_CONTEXT = (
    "이번에 처음 가요.", "오랜만에 다시 해 보려고요.", "주말에만 시간이 나요.",
    "혼자 참여하려고요.", "저녁에 갈 생각이에요.", "아직 신청 전이에요.",
    "가까운 곳을 찾다가 공지를 봤어요.", "운동을 좀 꾸준히 하고 싶어요.",
    "일단 한 번 가 보려고 해요.", "기초부터 배우고 싶어요.", "평일엔 퇴근이 늦어요.",
)
_REQUEST = (
    "모임은 어디서 만나나요?", "입문반에 빈자리가 있는지 궁금해요.", "수업은 몇 분 동안 하나요?",
    "모임에 가져갈 준비물을 알려 주세요.", "강습료는 얼마예요?", "체험 수업 신청 방법을 알고 싶어요.",
    "초급반은 몇 시에 시작해요?", "수업은 몇 명씩 듣나요?", "모임에 처음 가도 되나요?",
    "강습 일정을 어디서 보는지 알려 주세요.", "수업에 맞는 복장을 추천해 주세요.",
    "모임은 얼마나 자주 열리나요?", "강좌 접수 마감일이 언제예요?",
)
# Independent from every item in _REQUEST, including meeting place and price.
_OTHER = (
    "체험 후기는 어디서 보나요?", "주차는 어디에 하나요?", "탈의실이 있는지도 궁금해요.",
    "신청 취소 절차를 알려 주세요.", "대기 명단에 올리는 방법도 알려 주세요.",
    "휴강 공지는 어떻게 받나요?", "참가 확인서를 받을 수 있는지도 알고 싶어요.",
)
_DROP = (
    "그 질문은 취소할게요.", "아, 그건 방금 확인했어요.", "그건 다음에 여쭐게요.",
    "방금 한 질문은 없던 걸로 해 주세요.", "이건 이미 답을 들었네요.",
)


def daily(day: date) -> list[Example]:
    """Produce a live/withdrawn pair and a two-requests/replacement pair."""
    n = day.toordinal()
    result = []
    # Coprime cycles (16, 11, 13) give 2,288 days before the
    # sport + context + request tuple recurs within a given pair type.
    for offset in (0, 7):
        i = n + offset
        key, sport = _SPORTS[i % len(_SPORTS)]
        family = "synth-" + key
        context = _CONTEXT[i % len(_CONTEXT)]
        ask = sport + " " + _REQUEST[i % len(_REQUEST)]
        drop = _DROP[i % len(_DROP)]
        other = _OTHER[i % len(_OTHER)]
        if offset == 0:
            pair = (ask, context) if (n // 3) % 2 else (context, ask)
            # Keep lengths overlapping across labels. A second question
            # can have exactly as many sentences as a single request.
            live = (*pair, "공지를 읽어 봤어요.") if (n // 7) % 2 else pair
            result.append(Example(family, pair.index(ask) + 1, " ".join(live)))
            result.append(Example(family, 0, " ".join((*pair, drop))))
        else:
            both = (context, ask, other) if (n // 9) % 2 else (context, ask, other, "미리 알아보려고요.")
            result.append(Example(family, 0, " ".join(both)))
            replacement = (context, ask, drop, other) if (n // 5) % 2 else (ask, drop, other, context)
            result.append(Example(family, replacement.index(other) + 1, " ".join(replacement)))
    return result
