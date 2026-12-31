"""Validate local wording against the original note before displaying any suggestions."""
from dataclasses import dataclass
import re

from . import consultation_source as original
from . import wording_model
from .consultation_requests import request_hold, separate_question
from .consultation_text import (
    CLINICAL, DETAILS, DIRECTIVE, INJECTION, OTHER_PERSON, PAST, PERSON, PRIVATE,
    REPORTED_LIMIT, RETROSPECTIVE, UNAVAILABLE_DAY, UNKNOWN, UNSETTLED, compact,
)
from .wording_topics import (
    ACTIVITY, CHECKS as CHECKS, CONTEXT_CHECKS as CONTEXT_CHECKS, INTENT_CHECKS,
    grounded_topic, suggested_check, topic_wording, topics,
)

GENERIC = set("있을 있는 없는 없을 어떤 어떻 하고 하는 하면 싶은 싶어 것이 저는 지금 오늘 하실".split())


EXERCISE = re.compile(
    r"준비운동|정리운동|런지|버피|스쿼트|플랭크|푸시업|팔굽혀펴기|윗몸일으키기|줄넘기|계단|턱걸이|벤치프레스|데드리프트"
)
PRESCRIPTIVE = re.compile(
    r"해야|셔야|어야|려야|아야|필수|바람직|좋겠|적절|적합|필요하|늘리|늘려|줄이(?:고|는|기|면|자|세)|줄여|추가하|추가해|실시|실행|하자|하도록|하시길|하는게좋|하는것이좋"
)
NEUTRAL = GENERIC | set(
    "궁금 하시 있으 싶으 인지 대한 대해 거군 거네 시간 때는 달라 걱정 느끼 실제 계시 방법 좋을 언제 무엇 어디 차이 알고 "
    "이유 생각 상황 경우 비교 변화 정도 부분 인해 도움 필요 이용 하기 어떤 문제 정보 이해 내용 준비 고민 과정 질문 나와 "
    "누군 자신 보다 다른 만큼 중요 일상 확인 헷갈 시작 직후 다시 대비".split()
)


def safe_sentence(value: str, source: str, ending: str) -> bool:
    if not re.fullmatch(r"[가-힣 ,·]{5,100}" + ending, value):
        return False
    line = compact(value)
    if PRIVATE.search(line) or PERSON.search(value) or DIRECTIVE.search(line):
        return False
    if re.search(r"요시군요|요까|거시군요|싶으시는|느껴시|싶시|운동해도|문제가없|지장없|할수있게되|어렵시|궁금시|고민시|싶어시|하던데|요가고민|요고싶|상태시|중이시|하실수있|해도좋", line):
        return False
    if any(term not in source for term in DETAILS.findall(line) + CLINICAL.findall(line)):
        return False
    if any(name not in source for name in EXERCISE.findall(line) + ACTIVITY.findall(line)):
        return False
    if line not in source and (PRESCRIPTIVE.search(line) or original.AMOUNT.search(line)):
        return False
    # One shared word (e.g. "공원") cannot ground an unrelated activity.
    # Allow common connective and reflective wording, but require a source
    # anchor for each remaining word. This is not semantic verification.
    stems = {word[:2] for word in re.findall(r"[가-힣]{2,}", value)}
    return any(s in source and s not in GENERIC for s in stems) and all(
        s in source or s in NEUTRAL or (s == "걸리" and "걸려" in source) for s in stems)


def request_format(text: str) -> tuple[str, dict]:
    labels = topics(compact(text))
    return wording_model.request_format(labels, has_intent=any(label in INTENT_CHECKS for label in labels))


def question_only(question: str) -> dict:
    return dict(evidence=question, question=question, summary='', check='', fallback=['question'])


def _source_decision(text: str, source: str) -> dict | None:
    """Resolve holds and isolated questions without using the model's interpretation."""
    if INJECTION.search(source) or PERSON.search(text) or PRIVATE.search(source):
        return dict(evidence='', question='', summary='', check='', fallback=[])
    # Offline callers can replay raw completions without the API preflight.
    # Do not let a topic template or an invented model question bypass it.
    if isolated := separate_question(text):
        return question_only(isolated)
    if request_hold(text):
        check = ''
        if CLINICAL.search(source) or REPORTED_LIMIT.search(UNAVAILABLE_DAY.sub("", source)):
            check = "운동을 정하기 전에 담당자에게 가능한 활동과 제한을 확인하세요."
        elif RETROSPECTIVE.search(source):
            check = "처음 말씀하신 내용에서 무엇이 달라졌는지 함께 다시 짚어 보세요."
        return dict(evidence='', question='', summary='', check=check, fallback=['check'] if check else [])
    # A raw clause may contain someone else's identity or medical history.
    # In mixed-speaker notes, do not forward wording on their behalf.
    if OTHER_PERSON.search(source):
        check = "어느 분에게 적용되는 안내인지 담당자와 먼저 확인하세요." if (
            CLINICAL.search(source) or REPORTED_LIMIT.search(source)) else ""
        return dict(evidence='', question='', summary='', check=check, fallback=['check'] if check else [])
    return None


def _source_questions(text: str, source: str) -> tuple[list[str], str]:
    # A comma can connect both options in one question. Never extract just
    # the last half ("A or B?") or a trailing "really?" as a standalone ask.
    questions = []
    for sentence in re.split(r'[.。!！;\n]|(?<=\?)', text):
        if not sentence.strip().endswith('?'):
            continue
        parts = re.split(r'[,，]', sentence.strip())
        paired = len(parts) == 2 and all(re.search(r"(?:요|죠|까)[? ]*$", part) for part in parts)
        questions.append(sentence.strip() if paired else parts[-1].strip())
    direct = next((c for c in reversed(questions) if safe_sentence(c, source, r"(?:요|죠)\?")
                   and not RETROSPECTIVE.search(compact(c))
                   and not re.search(r"했죠|말했|이랬|지시|해도돼|해도되|^(?:진짜|정말)?(?:그런|그렇|맞나|그래)", compact(c))), '')
    return questions, direct


@dataclass(frozen=True)
class _ReviewedDraft:
    evidence: str
    question: str
    summary: str
    unsupported_detail: bool


def _review_draft(text: str, source: str, clauses: list[str], draft: wording_model.WordingDraft) -> _ReviewedDraft:
    evidence, question, summary = draft.evidence, draft.question, draft.summary
    if not 3 <= len(evidence) <= 240 or evidence not in text or compact(evidence)[:2] in GENERIC:
        evidence = ''

    unsupported_detail = any(term not in source for term in
                             DETAILS.findall(compact(summary)) + CLINICAL.findall(compact(summary)))
    # Keep the opening reflection only. Discard subsequent model commentary.
    summary = summary.partition(". ")[0] + ("." if ". " in summary else "")
    summary = summary.replace("싶시군요", "싶으시군요").replace("걱정이시는군요", "걱정되시는군요").replace("싶어시군요", "싶으시군요")
    question = question.replace("수업이 자리가", "수업에 자리가")
    question = re.sub(r"(일행|친구|강사|가족)에 (.+?달라)", r"\1에게 \2", question)
    summary = summary.replace("고민하고 계시는군요.", "고민이시군요.")
    summary = summary.replace("정신이 없으신 상황이시군요.", "정신이 없다고 느끼시는군요.")
    summary = re.sub(r"는 (?:경향이 있으|상황이 있으|상황이)시군요[.]$", "는군요.", summary)
    summary = re.sub(r"(하|되|으)신군요[.]$", r"\1시군요.", summary)
    summary = summary.replace("헷갈려서 혼란스러우시는군요", "헷갈리시는군요")
    if (not evidence or RETROSPECTIVE.search(compact(question))
            or not safe_sentence(question, source, r"요\?")):
        question = ''
    if (not evidence or not safe_sentence(summary, source, r"(?:군요|네요)\.")
            or re.search(r"해도|하셔|하실|하겠|괜찮|가능|없[다네]|되어|됩니다|되시|할수있|지금부터|당장", compact(summary).replace("걱정되시", ""))):
        summary = ''
    if re.search(r"저른|저는|제가|저만|저랑|모양이시|분위기이시|보이시|처럼느껴|것같|중이|하셨던것|없으시군요|(?:하고|하는)계시", compact(summary)):
        summary = ''
    if "어려" in summary and not re.search("어려|힘들|불편|부담", source):
        summary = ''
    if UNKNOWN.search(source) and re.search(r"미확인|안물어|못물어|확인못|확인안|안물었|못들었", source):
        question = summary = ''
    if PAST.search(source):
        past_topics = {name for clause in clauses if PAST.search(compact(clause))
                       for name in ACTIVITY.findall(compact(clause))}
        if any(name in compact(question + summary) for name in past_topics):
            question = summary = ''
        elif not re.search(r"싶|희망|볼까|할까", source) and re.search(r"싶|시작|계속|희망|배우|새로", question + summary):
            question = summary = ''
    return _ReviewedDraft(evidence, question, summary, unsupported_detail)


def wording(text: str, content: str) -> dict:
    draft = wording_model.decode(content)
    source = compact(text)
    decision = _source_decision(text, source)
    if decision is not None:
        return decision

    # Prefer a verbatim, self-contained question when the speaker already
    # supplied one. Do not add qualifiers or change an amount into a prescription.
    clauses = [c.strip() for c in re.split(r'[.。!！,，;\n]|(?<=\?)', text) if c.strip()]
    questions, direct = _source_questions(text, source)
    reviewed = _review_draft(text, source, clauses, draft)
    evidence, question, summary = reviewed.evidence, reviewed.question, reviewed.summary

    # Source-sensitive cases take precedence over the model's interpretation.
    # No generated prose can prescribe a dose, select an exercise, or grant clearance.
    fallback = ['check']
    if direct and evidence:
        question = direct
        fallback.append('question')
    key = grounded_topic(source, draft.check)
    check = suggested_check(source, key, evidence, questions)
    limit_report = REPORTED_LIMIT.search(UNAVAILABLE_DAY.sub("", source))
    clinical = CLINICAL.search(source) or limit_report
    conflict = None
    if clinical:
        conflict = re.search(r"상충|다르|어느쪽|엇갈|(?<!안)된다고|(?<!안)된댔|괜찮다고", source)
        ambiguous = (conflict or UNSETTLED.search(source) or UNKNOWN.search(source)
                     or re.search(r"잘못|착각|아니었|바뀌|됐대|풀렸|해제|철회", source)
                     or sum(bool(CLINICAL.search(compact(c)) or REPORTED_LIMIT.search(compact(c)))
                            for c in clauses) > 1
                     or len(re.findall(r"지말|피하(?:라|랬)|제한|금지|금기|안(?:된|돼|됩|됨)|쉬(?:라|랬)|중단", source)) > 1)
        if ambiguous or (limit_report and not (direct and evidence)):
            question = "운동을 정하기 전에 어떤 점을 더 확인해야 할까요?"
            fallback.append('question')
        summary = ("받으신 안내가 서로 맞는지 먼저 확인할 필요가 있습니다." if conflict else
                   "어떤 활동을 할 수 있는지 아직 확인이 필요합니다.")
        limit = next((re.sub(r"고?\s*(?:들었|했|하셨|써|적혀).*", "", c)
                      for c in clauses if re.search(r"지\s*말라(?:고|는)", c)), "")
        if not limit:
            limit = next((m[1] for clause in clauses if (m := re.fullmatch(
                r"((?:팔|다리|목|무릎|허리|어깨)(?:을|를)\s*(?:(?:깊이|많이|높이|크게)\s*)?"
                r"(?:굽히|펴|비트|올리|드|돌리)는\s*(?:건|것을)\s*피하라)고\s*(?:했어요|들었어요|하셨어요)", clause))), "")
        if (not ambiguous and re.fullmatch(r"[가-힣 ]{6,46}(?:지\s*말라|피하라)", limit)
                and not DIRECTIVE.search(compact(limit))):
            summary = f"‘{limit}’는 안내가 어떤 동작까지 적용되는지 확인이 필요합니다."
        check = "운동을 정하기 전에 담당자에게 가능한 활동과 피해야 할 동작, 제한이 적용되는 기간을 확인하세요."
        if UNKNOWN.search(source) and re.search(r"뻣뻣|아프|통증|불편|뻐근|저림", source):
            check = "불편한 점이 언제 나타나고 언제까지 이어지는지 확인한 뒤, 담당자에게 가능한 활동과 제한을 문의하세요."
        if limit_report and not ambiguous:
            summary = "어떤 경우에 제한이 적용되는지 먼저 확인할 필요가 있습니다."
            reported = next((c for c in clauses if re.fullmatch(r"[가-힣 ]{3,40}면\s*안\s*된대요", c)), "")
            if reported and not DIRECTIVE.search(compact(reported)):
                summary = f"‘{reported}’라고 말씀하셨습니다. 그 안내가 어디까지 적용되는지 확인이 필요합니다."
        fallback.append('summary')
    elif RETROSPECTIVE.search(source) and re.search(r"실제|정정|아니|다시보", source):
        # A recalled question may contain a withdrawn value. Do not pick
        # either amount for the member or turn deliberation into agreement.
        question = ""
        summary = "처음 말씀하신 내용과 뒤에 알려 주신 내용을 구분해 확인할 필요가 있습니다."
        check = "처음 말씀하신 내용에서 무엇이 달라졌는지 함께 다시 짚어 보세요."
        if re.search(r"등록|신청", source) and re.search(r"실제(?:로)?(?:배운|다닌|참여|수강|연습)", source):
            if re.search(r"더다닐지|계속다닐지|계속들을지|더들을지", source):
                question = "지금 듣는 수업을 계속할지 어떻게 판단하면 좋을까요?"
            summary = "등록한 시점과 실제로 참여한 기간을 구분해서 살펴볼 필요가 있습니다."
            check = "지금까지 배운 내용 중에서 익숙한 부분과 더 배우고 싶은 부분을 지도자와 짚어 보세요."
        fallback.extend(['question', 'summary'])
    elif UNSETTLED.search(source):
        # A correction can concern the background, not a decision to exercise.
        # Only the complete source-pair check below may restore this question.
        question = ""
        summary = "지금 여건에 맞는 방법을 찾으려면 무엇을 원하시는지부터 살펴보는 게 좋겠습니다."
        check = "지금도 원하시는 것과 당장은 부담스러운 것을 나눠서 생각해 보세요."
        fallback.extend(['question', 'summary'])
    elif (re.search(r"남은거리|잔여거리|남은시간|잔여시간", source)
          and re.search(r"실제|이미|지금까지", source) and re.search(r"화면|표시|떴", source)
          and not UNKNOWN.search(source)):
        summary = "남은 양과 지금까지 마친 양을 화면에서 어떻게 구분하는지 궁금하시군요."
        fallback.append("summary")
    elif re.search(r"물속|수중|수영장", source) and re.search(r"수영(?:을|은)?못(?:해|하|함|했)", source):
        question = "수영을 못해도 이용할 수 있는 구역이 있나요?"
        summary = "물속에서 활동하기 전에 이용할 수 있는 구역과 조건을 확인하고 싶으시군요."
        check = "시설 담당자에게 구역별 수심과 이용 조건, 현장에서 도움을 받을 수 있는지 먼저 문의하세요."
        fallback.extend(['question', 'summary'])
    elif key == '자료' and re.search(r"동작|운동|체조", source) and re.search(r"들으|듣고|말로", source) and re.search(r"그림|영상|사진", source):
        summary = "말로만 들은 동작을 눈으로도 확인하고 싶으시군요."
        fallback.append('summary')
    elif key == '측정':
        question = "측정 결과를 어떻게 읽으면 좋을까요?"
        summary = "수치를 해석할 때 어떤 조건에서 측정했는지도 함께 살펴볼 필요가 있습니다."
        fallback.extend(['question', 'summary'])
    elif re.search(r"세트|반복", source) and re.search(r"한꺼번에|연속|나눠|몰아서", source):
        question = "나눠서 하는 것과 한 번에 하는 것은 어떤 차이가 있을까요?"
        summary = "같은 횟수라도 세트를 나누는 방법과 쉬는 시간까지 함께 비교해야 합니다."
        check = "안내받은 횟수와 세트 수, 쉬는 시간을 구분해서 담당자에게 변경해도 되는지 먼저 확인하세요."
        fallback.extend(['question', 'summary'])
    elif key == '활동 기록' and re.search(r"제외|빼면|멈|기다|포함|신호|쉬었", source):
        if not question:
            question = "전체 시간과 실제로 움직인 시간을 어떻게 기록할까요?"
            fallback.append('question')
        summary = "중간에 멈춘 시간이 있으면 전체 경과 시간과 실제로 움직인 시간이 달라질 수 있습니다."
        check = "일지의 시간 항목이 전체 시간인지, 움직인 시간만 뜻하는지 먼저 확인하세요."
        fallback.append('summary')
    elif key == '활동 기록' and re.search(r"활동으로|운동으로", source):
        question = "평소에 움직이는 시간도 활동량에 포함될까요?"
        summary = "평소 활동량을 살펴볼 때는 실제로 움직인 시간과 쉬는 시간을 구분하는 게 중요합니다."
        fallback.extend(['question', 'summary'])
    elif key == "휴식" and not summary:
        summary = "활동 중에 언제, 얼마나 쉬면 좋을지 궁금하시군요."
        fallback.append("summary")
    elif evidence:
        q, s = topic_wording(source, key)
        if not question and q:
            question = q
            fallback.append('question')
        if not summary and s:
            summary = s
            fallback.append('summary')
    if ('summary' not in fallback and "고있" in compact(summary)
            and re.search(r"안[가-힣]{1,5}거(?:고|예요)", source)):
        summary = ""
        if "처럼" in source and re.search(r"또있|다른활동|대신", source):
            summary = "전에 즐기던 활동의 어떤 점을 다른 활동에서도 느끼고 싶은지 살펴보면 좋겠습니다."
            check = "예전에 재미있었던 점을 먼저 짚어 보고, 다른 활동에서도 그 느낌을 경험할 수 있는지 알아보세요."
            fallback.append('summary')
    if not summary and evidence and not clinical and not PAST.search(source):
        hand = re.search(r"(왼손|오른손)만쓰고있더라고요", source)
        if hand and ("번갈아" in source or "양쪽" in source):
            summary = f"{hand[1]}만 쓰게 된 순간이 있었군요."
            fallback.append("summary")
        elif "뒤꿈치가들떠요" in source and re.search("신발|운동화", source):
            summary = "뒤꿈치가 들뜨는군요."
            fallback.append("summary")
    if not summary and evidence and not clinical:
        # Restore a short, complete source statement with a polite ending.
        # Never use standalone numbers, fragments or an embedded instruction.
        for clause in clauses:
            for tail, ending in REFLECTIONS:
                if not re.search(tail, clause):
                    continue
                reflected = re.sub(tail, ending, clause)
                if safe_sentence(reflected, source, r"(?:군요|네요)\."):
                    summary = reflected
                    fallback.append('summary')
                    break
            if summary:
                break
    # Preserve both sides of an explicit question, including earlier denials,
    # instead of inferring that the last question itself was withdrawn.
    pair = original.account(text, source) if evidence else None
    if pair:
        context, ask = pair
        intent = compact(ask)
        if not clinical:
            check = original.follow_up(source, intent, check)
        # Keep the conservative check for restrictions, including those
        # requiring clarification. Never turn a conflicting report into advice.
        unresolved = clinical and (conflict or UNSETTLED.search(source) or
                                   not re.search(r"확인|문의|물어|여쭤", intent))
        if (not unresolved and not RETROSPECTIVE.search(intent)
                and not re.search(r"^(?:정말|진짜|그래|그렇|맞나|아니요|말했)", intent)):
            if (clinical or not context.endswith(".") or original.AMOUNT.search(source) or UNSETTLED.search(source)
                    or PAST.search(source) or UNKNOWN.search(source)
                    or (not summary and not reviewed.unsupported_detail)):
                return dict(evidence=evidence, question=ask, summary=f"“{context}”", check=check,
                            sourceQuote=True, fallback=["question", "summary", "check"])
            if safe_sentence(ask, source, r"(?:요|죠|까)\?"):
                question = ask
                fallback.append("question")
    return dict(evidence=evidence, question=question, summary=summary, check=check,
                fallback=list(dict.fromkeys(fallback)))


REFLECTIONS = [
    (r"게 되거든요$", "게 되시는군요."),
    (r"싶(?:어요|습니다|음|거든요|은데요|은데|다|다 함)$", "싶으시군요."),
    (r"고민(?:이에요|입니다| 중이에요| 중|임)?$", "고민이시군요."),
    (r"걱정(?:이에요|입니다|임)?$", "걱정되시는군요."),
    (r"달라요$", "다르군요."),
    (r"시간이 길어요$", "시간이 길군요."),
    (r"이잖아요$", "이군요."),
    (r"어려워요$", "어려우시군요."),
    (r"힘들어요$", "힘드시군요."),
    (r"부담돼요$", "부담되시는군요."),
]
