# 검증 방법

[프로젝트](../../README.md) · [전체 문서](index.md) · [English](../en/validation.md)

[웹과 Python 의존성](getting-started.md)을 먼저 설치하세요. 합성 결과지와 분리된 브라우저 프로필을 사용하고 테스트와 오류 보고에 개인 자료를 넣지 마세요.

```sh
.venv/bin/python -m pytest -q
npm --prefix frontend run build
.venv/bin/python -m pytest -q tools/test_licenses.py
.venv/bin/python tools/check_licenses.py
npm --prefix frontend exec -- playwright install chromium firefox webkit
npm --prefix frontend run test:e2e
npm --prefix frontend run test:compat -- --project=firefox --project=webkit
```

[Chromium 검사](../../frontend/playwright.config.ts)는 5204와 8014, [호환성 검사](../../frontend/playwright.compat.config.ts)는 5205를 사용합니다. 설치된 Chrome을 쓸 때는 `AUDITOR_CHROME_PATH`에 실행 파일 경로를 지정하세요.

측정일과 한 가지 이상 수치가 필요합니다. 체중 72.0 kg과 체지방량 18.0 kg을 넣고 25.0%가 표시되는지 확인하세요. 같은 탭을 새로고침한 뒤 입력값과 소수 자릿수를 대조하세요. 합성 자료로 [기존 기록 내보내기](storage.md)도 검사하세요.

브라우저 화면 크기는 기기를 모사합니다. 모의 판독 응답으로 실제 지면에 대한 macOS Vision의 정확도를 판단할 수 없습니다.

## 질문과 정정 확인

[설명 규칙](../../frontend/src/studio/explanation.ts)은 지면과 입력 판, 설명 자료 판을 대조합니다. [규칙 시험](../../frontend/tests/explanation.spec.ts)과 [화면 시험](../../frontend/tests/report.spec.ts)은 위 명령에 포함됩니다.

1. [예시](body-input.md)에 골격근량 28.0 kg을 추가하세요. 체지방량을 80 kg으로 바꾸면 해당 입력란에 오류가 표시되고 이전 계산과 인용이 사라져야 합니다.
2. 체중과 체지방량을 59.1 kg과 21.5 kg으로 바꾸면 체지방률이 약 36.4%로 계산돼야 합니다.
3. 골격근량과 내장지방레벨 질문을 차례로 열어 이전 질문의 수치가 남지 않는지 확인하세요. 종료하고 다시 시작하면 질문과 관심사가 비어 있어야 합니다.

## 판독 계약과 재시도

[서버 계약](../../backend/app/body_contract.py)과 [브라우저 검사](../../frontend/src/studio/bodyReader.ts)를 함께 갱신해야 합니다. `POST /api/v1/body-input/read`의 본문은 파일 바이트입니다. 헤더 `X-Sheet`와 `X-Request`는 각각 지면과 시도마다 새로 만드는 소문자 16진수 32자이며 `X-Revision`은 0부터 시작하는 입력 판입니다. 세 값은 성공 응답의 `identity`에 돌아옵니다. 같은 판을 재시도해도 요청 ID를 새로 만듭니다. 이전 형식의 클라이언트는 호환되지 않습니다.

[파서 시험](../../backend/tests/test_body_sheet.py)은 합성 좌표와 숫자를 바꿔 현재값과 과거값, 중복과 상충을 구분합니다. [브라우저 시험](../../frontend/tests/body-input-mobile.spec.ts)은 서버가 만든 예시를 검사하고, 전송 취소가 실패한 조건에서 수정·교체·종료 후 늦은 응답이 폐기되는지 확인합니다. 성공 응답의 `result`는 수기 대조 사유 또는 검사일시와 다섯 항목별 후보·오류입니다. 모두 미확인 상태입니다. 규격이 깨지면 응답 전체를 배제합니다.

## 문장 분석 비교

[규칙](../../shared/intent.json)으로 후보 구절을 제한하고 [구조화 출력](https://docs.ollama.com/capabilities/structured-outputs)으로 구절별 주체·부정·철회 여부와 다음 확인 단계를 받습니다. [서버](../../backend/app/intent.py)와 [브라우저](../../frontend/src/studio/intent.ts)가 근거와 규격을 검사합니다. `POST /api/v1/report/intent`는 `text`와 `identity`를 받습니다. 지면·입력 판·요청 ID 외에 발화 ID와 규칙 판이 일치하고 `confirmed`가 false인 응답만 검토합니다. [서버 시험](../../backend/tests/test_intent.py)과 [화면 시험](../../frontend/tests/intent.spec.ts)은 모델을 모사합니다.

1. 위의 72.0 kg 예시로 허벅지 근육 키우기, 월·금, 집, 20분을 선택하고 체지방량과 체지방률의 차이를 여세요.
2. 새 세션에서 같은 값을 확인하고 [실제 로컬 모델](getting-started.md)로 “지방이 18인데 옆에는 왜 25예요? 허벅지를 키우고 싶고 월·금엔 집에서 20분 돼요.”를 분석하세요. 다섯 후보의 인용과 확인 후 계산·선택 내용을 비교하세요.
3. “체지방률 25가 아니라 24예요.”를 입력하세요. 이전 설명이 사라지고 직접 정정하기 전까지 기존 숫자가 유지돼야 합니다. 분석 대기 중 취소하거나 종료한 뒤 늦은 후보가 표시되지 않는지 확인하세요.

두 경로의 순서를 바꿔 각 3회 이상 반복하세요. 같은 값 확인 후 설명까지와 시작부터 정정·재확인·종료까지의 시간, 조작·입력 글자 수, 누락·오인·복구를 따로 기록하세요. 합성 사례와 자동 조작 시간으로 사용자의 수고나 임상적 타당성을 판단할 수 없습니다.
