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

날짜, 측정값, 대조 확인 중 하나라도 빠지면 확정할 수 없는지 확인하세요. 체중 72 kg, 지방량 18 kg, 체지방률 25%를 입력한 뒤 24%로 바꾸면 상충 안내가 나타나야 합니다. 합성 저장본으로 [읽기 전용 내보내기](storage.md)를 확인하고 원래 암호문이 그대로인지 대조하세요.

브라우저 화면 크기는 기기를 모사합니다. 모의 판독 응답으로 실제 지면에 대한 macOS Vision의 정확도를 판단할 수 없습니다.
