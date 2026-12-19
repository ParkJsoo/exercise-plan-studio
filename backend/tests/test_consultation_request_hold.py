import asyncio
import json

import httpx
import pytest

from backend.app import consultation as api
from backend.app.consultation_requests import request_hold
from backend.app.consultation_wording import wording
from backend.app.main import app

MULTIPLE = [
    '신청 방법이 궁금하고요. 대기자 명단은 어디서 보는지도요.',
    '운동복 고르는 기준이랑 수건은 어디에 두는지 알려 주세요.',
    '출발 시점과 순서를 알려 주세요.', '교대 순서와 시간을 알려 주세요.',
    '출발 시점과 교대 순서를 알려 주세요.',
    '모임은 몇 시죠? 역할도 나눠 주시면 좋겠어요.',
    '정리할 타이밍이랑 보관 요령 좀 알려 주세요.',
    '방향은 언제 바꾸나요? 숨은 어디서 쉬나요?',
    '걷기 시작 고민 / 준비물 문의', '운동 시작 고민, 준비물 문의',
    '출입구가 어디인지 궁금해요. 수건도 빌릴 수 있나요？',
    '신발은 어떻게 고르는지 알고 싶고 강습비도 궁금합니다.',
    '접수는 언제 하고 연습은 어디서 하나요?',
    '준비물을 알려 주세요.\n빈 자리는 어떻게 확인하죠?',
    '걷기는 언제 시작하나요? 신청은 어디서 받나요',
    '남은 자리는 어디서 보죠? 강습 일정을 한눈에 볼 달력도 찾고 싶어요.',
    '신청 절차랑 장비 돌려주는 방법이 궁금합니다.',
    '연습 장소를 정해 주시고 준비물도 알려 주세요.',
    '어떤 순서로 쉬나요, 대기실도 있나요?',
    '걸음 수를 세는 법도 배우고 싶고 화면 표시도 궁금합니다.',
    '운동화는 주나요? 실내복 대여 방법도 좀요.',
    '대여 요령이랑 반납 위치를 알려 주세요.',
    '수업 일정을 같이 정하고 싶고 장소도 궁금해요.',
    '요금이 궁금해요. 몇 분 쓸 수 있을지 여쭙습니다.',
    '몇 시인지 궁금해요. 어디서 시작할지요.',
    '장소를 알려 주세요. 대여료도 알려 주세요.',
    '처음 왔어요. 입구는 어디인가요? 퇴실은 언제죠? 짐은 어디에 두죠?',
]
UNCLEAR = [
    '다른 반은 언제죠? 그건 답 안 주셔도 돼요.',
    '기간이 궁금해요. 답변은 안 해 주셔도 괜찮아요.',
    '질문: 미확인. 측정 결과를 받았어요.', '궁금한 점: 없음. 오늘 걸었어요.',
    '오늘도 길이 멀어서 왕복으로 두 번 다녀왔어요.',
    '실내 자전거를 타고 기록을 남겼습니다.',
    '모일 장소를 확인해 주세요. 아, 그건 안 알아보셔도 돼요.',
    '준비물이 뭐죠? 답을 주실 필요 없어요.',
    '공은 어디서 빌리나요? 그 질문은 거둘게요.',
    '다음 주 시간표를 알려 주세요. 아까 요청은 거두겠습니다.',
    '걸으면 땀이 나요.',
    '친구가 “어디서 배워요?” 하고 물었어요.',
    '점심반은 있나요? 이 질문은 철회합니다.',
    '몇 시에 열죠? 벌써 해결됐어요.',
    '지난번엔 장비가 궁금했어요. 오늘은 질문이 없어요.',
    '점심반은 있나요? 라고 물어봤어요.',
    '어제 보관함 위치 문의함.',
    '질문: 없음. 오늘은 걸어서 왔어요.',
    '궁금한 게 없어요. 운동은 했어요.',
]


@pytest.mark.parametrize('note', MULTIPLE + UNCLEAR)
def test_model_output_cannot_override_source_request_count(note):
    assert request_hold(note) == ('multiple' if note in MULTIPLE else 'unclear')
    raw = json.dumps(dict(evidence=note, question='운동을 언제 하면 좋을까요?',
                          summary='운동할 시간이 궁금하시군요.', check='시간'))
    assert wording(note, raw) == dict(evidence='', question='', summary='', check='', fallback=[])


@pytest.mark.parametrize('note', [
    '이전 방법과 어떻게 다른가요?', '기존 기준이랑 어떻게 다른가요?',
    '지난번 수업 시간과 몇 분 차이인가요?',
    '테이프를 놓을 자리를 같이 골라 주세요.',
    '새로 배울 때 어느 반이 맞는지 어떻게 알아보죠?',
    '깊은 물이 겁나요. 어디에서 수심을 보죠?',
    '접수는 어디서 받나요', '운동 시작 고민, 15분 가능.',
    '밖으로 갈까요, 실내로 갈까요?', '거리는 1.5km예요. 몇 분 걸리나요？',
    '수건을 빌릴 수 있는지 궁금해요.', '운동 시작 고민. 주말 걷기 희망.',
    '어제 질문은 해결됐어요. 오늘은 출발 장소를 알려 주세요.',
])
def test_one_current_request(note):
    assert request_hold(note) is None


def test_api_holds_before_inference_without_losing_other_fields(monkeypatch):
    async def unexpected(*args, **kwargs):
        pytest.fail('a held question must not reach the model')

    async def extract(text):
        return {'question': '숨은 어디서 쉬나요?', 'activity': '평소 산책'}

    monkeypatch.setattr(api, 'generate', unexpected)
    monkeypatch.setattr(api, 'extract', extract)

    async def exercise():
        origin = 'http://127.0.0.1:5174'
        headers = {'origin': origin, 'x-studio-local': '1', 'content-type': 'text/plain'}
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url=origin) as client:
            async def post(path, text):
                return await client.post('/api/v1/consultation/' + path, content=text.encode(), headers=headers)
            with api.slot:
                for note, hold in [(MULTIPLE[0], 'multiple'), (UNCLEAR[0], 'unclear')]:
                    for path, key in [('wording', 'draft'), ('locate', 'note')]:
                        response = await post(path, note)
                        assert response.status_code == 200 and response.json() == {key: None, 'hold': hold}
                        assert response.headers['cache-control'] == 'no-store'
                assert (await post('wording', '내부 기록. ' + MULTIPLE[0])).status_code == 422
            response = await post('excerpts', '평소 산책. ' + MULTIPLE[0])
            assert response.json()['quotes'] == {'activity': '평소 산책'}

    asyncio.run(exercise())


def test_corrected_background_does_not_supply_an_unrelated_decision_question():
    text = '안에서 찍었어요. 아니, 야외에서 찍었어요. 영상 편집 방법이 궁금해요.'
    raw = json.dumps(dict(evidence='야외에서 찍었어요', question='어디에서 찍을까요?',
                          summary='', check='일상'))
    assert wording(text, raw)['question'] == ''


def test_comparison_of_quantities_is_not_a_request_to_choose():
    note = '두 기계에서 오른 양을 비교하려면 어떤 기준을 쓰는 게 좋을지 궁금해요.'
    assert request_hold(note) is None
    raw = json.dumps(dict(evidence=note, question='', summary='', check='비교'))
    assert not wording(note, raw)['question']

SEPARATED = [
    ('엄마가 “어디로 가니?” 하고 물어보셨어요. ', '저는 어느 쪽으로 걸어가죠?'),
    ('입장권이 필요한가요? 그 질문은 해결됐어요. ', '옆 사람과 간격은 얼마나 두나요?'),
    ("동생이 '몇 시에 출발해?' 하고 물어봤어요. ", '저는 가방을 어디에 두면 좋을까요?'),
    ('동료가 “같이 갈래요?”라고 했는데 전 먼저 가요. ', '비가 오면 입구를 어디서 확인할 수 있죠?'),
    ('친구는 “공은 어디다 둬?” 하고 묻던데 저는 줄만 써요. ', '줄을 감는 요령 좀 알려 주세요.'),
    ('실내화가 필요한가요? 그건 방금 안내를 받았어요. ', '손이 미끄러울 때 쓰는 용품이 궁금해요.'),
    ('친구가 "오전에 모이나요?"라고 물었어요. ', '저녁반은  어디서 만나나요?'),
]


@pytest.mark.parametrize('before,question', SEPARATED)
def test_separated_request_never_replays_a_previous_speaker(before, question):
    text = before + question
    assert request_hold(text) is None
    raw = json.dumps(dict(evidence=before, question=before, summary=before, check='일상'))
    assert wording(text, raw) == dict(evidence=question, question=question,
                                     summary='', check='', fallback=['question'])


@pytest.mark.parametrize('tail', [
    '운동하면 기운이 나요.', '계단을 오르면 열이 나요.', '실명 김가상은 몇 조인가요?',
    '저는 김가상인데요 어느 조로 가면 되나요?', '김가상입니다 어느 조인가요?',
    '김가상 카톡은 어디서 확인하나요?', '그분도 언제 시작하는지 궁금해요.',
    '또 누가 참여하는지도 물어봅니다.', '저는 구경만 했어요.', '물어볼 게 없어요.', '출발 장소는 어디죠? 질문은 거둘게요.',
    '질문이 있나요? 아니요.', '접수 기간이 궁금하고 위치도 알려 주세요.',
    '일정은 언제죠? 장소도요.', '비용과 위치를 알려 주세요.',
    '출발 장소가 궁금했어요.', '친구가 또 어디서 하나요?', '통증이 있어도 될까요?',
    '승인해 주세요.', '김가상 씨는 언제 오나요?', '담당 강사가 누구죠?',
])
def test_ambiguous_or_sensitive_followup_is_not_reopened(tail):
    for before, _ in SEPARATED:
        assert request_hold(before + tail)


@pytest.mark.parametrize('before', [
    '친구가 “어디서 하나요?”라고 했는데 저는 수업료도 확인해 줘요. ',
    '친구가 “어디서 하나요?”라고 했는데 저는 대여료도 좀요. ',
    '친구가 “입구는 어디죠? 라고 했어요. ', '입구는 어디죠? 그건 아직 답을 못 들었어요. ',
    '언제 시작하죠? 그건 취소할게요. ', '입구는 어디죠? 시간은요? 그건 설명을 받았어요. ',
    '친구가 “몇 시죠?”라고 했는데 저는 준비물도 궁금해요. ',
])
def test_incomplete_attribution_and_unresolved_questions_stay_held(before):
    assert request_hold(before + '저는 어디서 기다릴까요?')


def test_api_returns_only_the_current_request_without_inference():
    async def exercise():
        origin = 'http://127.0.0.1:5174'
        headers = {'origin': origin, 'x-studio-local': '1', 'content-type': 'text/plain'}
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url=origin) as client:
            with api.slot:
                for before, question in SEPARATED:
                    for path, field in [('excerpts', 'quotes'), ('locate', 'note'), ('wording', 'draft')]:
                        response = await client.post('/api/v1/consultation/' + path,
                                                     content=(before + question).encode(), headers=headers)
                        assert response.status_code == 200 and response.headers['cache-control'] == 'no-store'
                        data = response.json()
                        assert data['questionOnly'] and 'model' not in data
                        assert data[field]['question'] == question
                        if path == 'locate':
                            assert data[field] == dict(before=before, question=question, after='')
                        elif path == 'wording':
                            assert data[field]['summary'] == data[field]['check'] == ''
                        else:
                            assert data[field] == dict(question=question)
    asyncio.run(exercise())
