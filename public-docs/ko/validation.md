# 검증 방법과 지원 범위

[프로젝트 소개](../../README.md) · [English](../en/validation.md) · [기술 구조](technical-architecture.md)

## 무엇을 직접 확인해야 하나요?

**건강 기록과 운동 제한을 원문과 대조하세요.** 예를 들어 **운동 제한 없음 확인**을 선택하고 건강 확인란에 `스쿼트는 허용하지 않음`을 적으면 맨몸 스쿼트가 포함된 계획의 확정이 차단됩니다. 건강 메모의 “스쿼트는 당분간 피해주세요”나 “걷기는 당분간 쉬세요”처럼 보류를 요청하는 표현도 해당 운동과 대조합니다. ‘보행 허가 전’은 확인할 항목으로 남기고, ‘걷기는 가능하나 자전거는 보류’처럼 운동별 조건이 다르면 각 운동과 대체 후보를 따로 대조합니다. 보류 기간과 허용 범위는 직접 확인하세요. 다른 표현은 놓칠 수 있습니다. 검토 결과가 ‘충돌 없음’이어도 원문과 설정이 다르면 확정을 멈추세요. 출처와 적용 범위를 확인하고 제한과 계획을 정정한 뒤 다시 검토하세요. [1회 상담](consultation.md)에서도 같은 주의가 필요합니다.

- 자동 추천은 아동·청소년과 재활 단계 선택을 지원하지 않습니다. [재활 계획](rehabilitation.md)에는 담당자가 확인한 지시와 허용 범위가 필요합니다.
- 일반 초안의 부하와 분량은 전문가가 확인한 방법과 실제 수행 반응에 맞춰 조정하세요. 텍스트만으로 건강 제한 해제를 판단할 수 없습니다.
- 실제 전문가의 작업 효율, 추천 품질, 임상 효과, 실제 체성분 자료의 인식 정확도는 각각 별도 검증이 필요합니다.

## 수기 작성과 앱 사용 비교

저장소를 내려받아 [관찰 기록지](../../evals/workflow/index.html)를 브라우저에서 여세요. 같은 폴더에 CSS와 JS가 필요합니다. 기록지는 한국어이며 서버에 전송하지 않습니다. [테스트](../../frontend/tests/workflow-evaluation.spec.ts)는 모의 시계로 기록과 계산만 확인합니다.

1. **준비** — 관찰자는 연습과 동의한 전문가의 실제 수행을 구분합니다. 같은 기기, 앱 버전, 수기 도구와 연습 시간을 사용하세요. 조건별로 파일을 분리하고 버전과 도구를 따로 적어 두세요. 참가 순번은 1부터 차례로 부여합니다. 이름과 실제 회원 정보는 쓰지 마세요.
2. **두 과제** — 같은 사람이 빈 문서와 앱에서 각각 2주 계획을 작성합니다. 사례 A와 B는 연령과 날짜가 다르고 시간·장비·목표가 같습니다. 네 순번마다 사례와 도구의 시작 순서를 교차합니다. 두 번째 과제에 첫 결과를 복사하지 마세요.
3. **측정** — 사례 공개부터 네 회차의 첫 초안이 갖춰질 때까지, 이어서 검토와 회원용 PDF 열람까지 시간을 잽니다. 앱에서는 초안 생성 직후 첫 시점을 기록하세요. 시계는 계속 흐릅니다. 중단과 20분 초과도 남기세요.
4. **채점** — PDF에서 일정·시간 상한·장비와 각 운동의 순서·분량·강도·휴식·조절 조건을 확인합니다. 누락은 따로 표시하세요. 첫 초안 이후 한 회차에서 걷기 시간과 강도를 바꾸면 2건, 같은 시간을 두 번 고치면 1건입니다. 운동 추가·삭제·교체는 각각 1건으로 세고 그에 딸린 필드는 중복 집계하지 않습니다. 자동 대안으로 바꾼 항목도 포함합니다.
5. **결과 보관** — 탭을 닫기 전에 JSON 파일을 받고 실제 저장 여부를 확인한 뒤 저장 확인 버튼을 누르세요. 같은 구분에서 순번이 겹치지 않는 파일을 함께 열 수 있습니다. 첫 과제만 저장했다면 그 순번으로 이어서 기록하세요. 최신 파일에는 이전 기록도 들어 있습니다.

전체 시도 중 완료 수와 앱 완료 중 수정 0건을 함께 봅니다. 시간과 수정량은 두 과제를 모두 완료한 사람별로 수기 값에서 앱 값을 뺀 후 중앙값을 구합니다. 양수는 앱에서 감소했다는 뜻입니다. 작은 표본, 순서 효과와 관찰자 판단을 고려하세요. 수정 0건만으로 추천 적합성이나 회원의 이해도를 판단할 수 없습니다.

## 소프트웨어 회귀 테스트

[GitHub Actions](../../.github/workflows/ci.yml)는 푸시와 `main` 대상 풀 리퀘스트에서 Python 3.12와 Node.js 24로 의존성을 설치한 뒤 pytest, 타입 검사, 프로덕션 빌드와 Playwright 전체 테스트를 실행합니다. Ubuntu에서 Chromium으로 화면 크기를 모사합니다. 실제 모바일 기기와 macOS의 Vision OCR은 이 검사 범위에 포함되지 않습니다.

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

빌드 후 [브라우저 호환성 검사](../../frontend/playwright.compat.config.ts)를 별도로 실행할 수 있습니다. Chromium·Firefox·WebKit에서 계획과 [1회 상담](../../frontend/tests/visit-browser.spec.ts)의 확정과 PDF 다운로드, 암호화 저장·복원, 잠금 오류 복구를 확인합니다. 390·820px에서는 터치를 모사하고 1320px에서는 마우스를 사용합니다. Firefox는 모바일 모드 없이 창 크기와 터치 입력을 설정합니다.

```sh
npm --prefix frontend exec -- playwright install chromium firefox webkit
npm --prefix frontend run test:compat
```

이 검사는 API 없이 웹 미리보기 서버만 사용합니다. 기본 포트 5205는 `STUDIO_COMPAT_PORT`로 변경할 수 있습니다. 합성 화면과 PDF는 `.cache/compat/`에 저장되며 다음 실행 때 교체됩니다.

| 확인 대상 | 예시 |
|---|---|
| [백엔드](../../backend/tests/) | 로컬 API 응답, 기존 검사 규칙, 입력 오류 |
| [기간 계획](../../frontend/tests/studio-mobile.spec.ts) | 360·390·768·1024px에서 새 계획과 기존 계획의 패널 전환, 화면 회전 모사, 수정, 대안 적용, 재검토, 확정 |
| [키보드 탐색](../../frontend/tests/keyboard-navigation.spec.ts) | 390·820·1320px에서 계획·상담 전환, 검토 이동, 취소 후 초점 복귀. 실제 화면 읽기 프로그램으로는 검증하지 않았습니다. |
| [터치 모사](../../frontend/tests/plan-touch.spec.ts) | 390·820px에서 버튼 탭, 1320px에서 클릭, 회전 모사, 시간 초과 수정, 재검토, 확정 후 PDF 쪽수와 다시 연 저장본 확인 |
| [1회 상담](../../frontend/tests/visit-workflow.spec.ts) | 390·768·1360px에서 행동 일부 선택과 보류, 안내문 확정, 전달 기록 |
| [계획 모델](../../frontend/tests/studio-model.spec.ts) | 회원·계획 변경 후 검토 무효화, 일·주·월·기간 집계 |
| [모델 모듈](../../frontend/tests/plan-modules.spec.ts) | 실행 시 순환 참조 검사, 2주 계획 생성부터 시간 단축·재검토·확정까지 버전과 분량 대조 |

화면 크기 모사는 실제 iOS·Android의 터치와 키보드, 카메라, 잠금 후 복귀, 인쇄와 PDF 전달을 보증하지 않습니다. [체성분 자동 읽기](body-input.md)는 로컬 Mac에서만 지원합니다.

## 선택 기능 · 기존 유산소 검사기

[기존 검사기](http://127.0.0.1:5174/?legacy=1)는 일반 성인이 한 유산소 세션을 매주 반복하는 사례에서 시간, 휴식, 장비, 강도 표현과 명시한 제한을 검사합니다. 기간 계획과 상담은 이 기능을 사용하지 않습니다.

**예제로 검사**는 저장된 추출 결과를 재생합니다. **내 계획 검사**는 로컬에서 실행 중인 Ollama와 설치된 모델이 필요합니다. `YOUR_LOCAL_MODEL`을 `ollama list`에 표시된 이름과 태그로 바꾸세요. 아래 명령은 모델을 다운로드하거나 구매하지 않습니다.

```sh
npm --prefix frontend run build
AUDITOR_SERVE_WEB=1 AUDITOR_OLLAMA_MODEL=YOUR_LOCAL_MODEL \
  .venv/bin/python -m uvicorn backend.app.main:app --host 127.0.0.1 --port 5184
```

[로컬 모델을 설정한 검사기](http://127.0.0.1:5184/?legacy=1)에서 **내 계획 검사**를 선택하세요. 계획 원문은 3,500자, 이용 조건은 1,500자까지 입력할 수 있습니다. 앱은 이 입력을 파일에 저장하지 않습니다. 모델 제공자의 보관 정책은 별도로 확인하세요. Ollama 포트가 11434와 다르면 서버 실행 시 `AUDITOR_OLLAMA_PORT`를 지정하세요.

### 기존 파서 평가

[평가 실행기](../../evals/llm_audit.py)에 맞는 합성 자료를 별도로 준비하세요. `/path/to/corpus`는 `manifest.json`과 선택한 분할의 `cases.json`이 있는 루트입니다. 예를 들어 개발 사례는 `development/cases.json`에 둡니다.

```sh
.venv/bin/python -m evals.llm_audit --corpus /path/to/corpus --split development --model YOUR_LOCAL_MODEL
```

검증용은 `--split validation`, 단일 사례는 `--case-id`, 다른 Ollama 포트는 `--port`를 사용하세요. 기록은 기본적으로 `artifacts/llm-parser/`에 남습니다. 공개 테스트 자료와 일반 로그에 실제 회원 정보를 넣지 마세요.

실패·보류는 완료와 구분합니다. 완료 수는 처리 과정을 끝낸 건수입니다. 추출 정확도나 기간 계획 추천 품질은 이 수치로 판단할 수 없습니다.
