# 검증 방법과 지원 범위

[프로젝트](../../README.md) · [설치와 개발](index.md#설치와-개발) · [사용 안내](index.md) · [English](../en/validation.md)

[개인 계획 테스트](../../frontend/tests/personal-week.spec.ts)는 합성 답변을 사용해 첫 회차 수정, 두 번째 회차 유지, 저장과 재열기, 제한을 알렸을 때의 보류를 확인합니다. 화면 크기를 바꾼 브라우저 테스트로 실기기 사용성이나 운동의 적합성을 판단할 수 없습니다. [직접 따라 하기](first-consultation.md)

## 직접 확인할 항목

가상 사례를 사용하세요. 이름, 연락처와 실제 건강 자료는 테스트나 오류 보고에 넣지 마세요.

| 과업 | 확인할 결과 |
|---|---|
| 운동할 시간에 “평소 40분, 가끔 한 시간도 가능해요” 입력 | 평소 40분이 기준이 됩니다. 여러 시간이 모호하면 다시 묻습니다. |
| [첫날 변경](plan-chat.md) 미리보기와 되돌리기 | 적용 전에는 원래 운동량을 유지합니다. 적용 후 되돌리면 시간과 세트 수가 돌아옵니다. |
| 증상 또는 제한 여부에 **있거나 잘 모르겠어요** 선택 | 계획 작성을 보류합니다. 이전에 저장한 기록은 남습니다. |
| [저장 후 다시 열기](storage.md)와 PDF 받기 | 적용한 계획의 날짜, 운동 순서와 분량이 일치해야 합니다. PDF에 대화와 결과지 원본이 없는지 확인합니다. |
| [체성분 입력](body-input.md) | 원본과 날짜, 소수점과 단위를 대조합니다. 자동으로 읽지 못한 값은 직접 입력합니다. |

브라우저의 기본 응답이나 모의 API 결과만으로 모델 연결을 확인할 수 없습니다. [로컬 AI 설정](getting-started.md#로컬-ai-설정)에서 실제 모델의 응답 표시를 확인하세요. 자동 검사는 모든 문장과 운동 제한을 해석하지 못하며 운동 허가나 임상 효과를 보장하지 않습니다.

## 소프트웨어 회귀 테스트

[GitHub Actions](../../.github/workflows/ci.yml)는 푸시와 `main` 대상 풀 리퀘스트에서 Python 3.12와 Node.js 24로 의존성을 설치한 뒤 pytest, 타입 검사, 프로덕션 빌드와 Playwright 전체 테스트를 실행합니다. Ubuntu에서 Chromium으로 전체 검사를 실행하고 Firefox와 WebKit에서 아래 호환성 검사를 병행합니다. 세 브라우저 모두 화면 크기를 모사합니다. 실제 모바일 기기와 macOS의 Vision OCR은 이 검사 범위에 포함되지 않습니다.

[웹 앱과 선택 API 의존성](getting-started.md)을 모두 설치한 후 저장소 루트에서 실행하세요. 브라우저 테스트는 **빌드된 앱**을 사용합니다. 프런트엔드를 바꿨다면 다시 빌드하세요.

```sh
.venv/bin/python -m pytest
npm --prefix frontend run build
npm --prefix frontend exec -- playwright install chromium
npm --prefix frontend run test:e2e
```

이미 설치한 Chrome을 쓰려면 위의 마지막 두 명령 대신 아래처럼 실제 실행 파일 위치를 지정하세요.

```sh
AUDITOR_CHROME_PATH="/path/to/chrome" npm --prefix frontend run test:e2e
```

[Playwright 설정](../../frontend/playwright.config.ts)은 별도 API와 웹 서버를 각각 8014, 5204 포트에 띄웁니다. 포트가 사용 중이면 테스트 실행 시 `STUDIO_TEST_API_PORT`, `STUDIO_TEST_WEB_PORT`를 지정하세요.

빌드 후 [브라우저 호환성 검사](../../frontend/playwright.compat.config.ts)로 Chromium, Firefox와 WebKit에서 주요 흐름을 확인하세요. 이 검사는 별도 API 없이 웹 미리보기 서버만 사용합니다. 기본 포트 5205는 `STUDIO_COMPAT_PORT`로 변경할 수 있습니다.

```sh
npm --prefix frontend exec -- playwright install chromium firefox webkit
npm --prefix frontend run test:compat
```


## 운동과학 참고 자료

[출처 목록](../../data/evidence/2026-12-18.jsonl)에서 확인일과 문헌 위치를, [지식 자료](../../data/knowledge/v1.json)에서 연구 대상과 적용 범위를 확인하세요. 아래 명령은 설치한 자료를 로컬에서 조회합니다. 검색 결과만으로 특정 개인에게 적절한 운동량을 판단할 수 없습니다.

```sh
.venv/bin/python -m tools.evidence --topic strength --lang en
.venv/bin/python -m tools.knowledge --domain activity --age 18
```
