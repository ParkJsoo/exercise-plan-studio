# 제3자 소프트웨어 고지

[프로젝트](../../README.md) · [전체 문서](index.md) · [이용 범위](license.md) · [English](../en/third-party-notices.md)

[구성요소 목록](../../third-party/inventory.tsv)에서 버전과 라이선스, 배포 범위 및 무결성 값을 확인할 수 있습니다.

## 웹 배포

웹 번들에는 MIT 라이선스의 React, React DOM과 Scheduler가 들어 있습니다. 배포할 때 생성된 `frontend/dist/licenses/dependencies.md`를 함께 제공하세요. 화면에는 시스템 글꼴을 사용합니다. PDF는 pdf-lib 1.17.1과 fontkit 2.0.4로 만들고 [Pretendard 1.3.9](https://github.com/orioncactus/pretendard/releases/tag/v1.3.9)의 원본 Regular TTF를 포함합니다. 글꼴은 SIL OFL 1.1을 따릅니다. 배포 시 별도 작업 스크립트의 `frontend/dist/licenses/worker.md`와 [추가 고지](../../frontend/public/licenses/pdf-components.txt)도 함께 제공하세요.

## 서버와 개발 도구

[Python 설치 목록](../../requirements.lock)은 서버 14개와 테스트 전용 8개입니다. 서버에서 사용하는 FastAPI와 그 의존성 Pydantic은 MIT, 서버의 Uvicorn과 테스트용 HTTPX는 BSD-3-Clause입니다. 이 목록을 모두 설치한 환경을 넘기면 테스트 도구도 포함됩니다. 컨테이너, 설치 프로그램, 가상환경을 전달할 때 해당 버전의 `.dist-info/licenses/`, 소스 내 별도 고지와 필요한 라이선스·면책문을 보존하세요. Click의 optparse, Uvicorn의 Django 유래 타입, idna의 Unicode 자료와 네이티브 모듈 및 런타임도 확인하세요.

[certifi 2026.11.20](https://pypi.org/project/certifi/2026.11.20/)은 HTTPX와 httpcore가 사용하는 MPL-2.0 구성요소입니다. 서비스 운영 중 서버 내부에서만 사용할 때와 외부에 사본을 제공할 때의 조건이 다릅니다. 사본 제공 시 인증서 번들 관련 고지와 [MPL-2.0](https://www.mozilla.org/en-US/MPL/2.0/)을 유지하고 적용 대상 소스와 변경분에 대한 권리를 보존하세요. 실행 형태로 제공한다면 수령자가 해당 버전의 적용 대상 소스를 적시에 구할 수 있게 하고 방법을 알려야 합니다. [Mozilla 설명](https://www.mozilla.org/en-US/MPL/2.0/FAQ/)을 참고하세요. 이 저장소는 서버 이미지나 실행 파일을 배포하지 않습니다.

### 패키지 내부 구성요소

목록의 `cargo` 101행은 pydantic-core 2.50.5가 제공한 CycloneDX 명세에서 가져왔습니다. `required` 97개와 `excluded` 4개는 명세의 분류입니다. 실제 바이너리에 연결된 코드의 별도 증명으로 사용할 수 없습니다. r-efi의 MIT, Apache-2.0, LGPL 선택지 중 하나를 충족할 수 있고, unicode-ident는 선택한 MIT 또는 Apache-2.0 조건과 [Unicode-DFS-2016](https://spdx.org/licenses/Unicode-DFS-2016.html)을 함께 검토해야 합니다. 배포할 때는 선택한 조건의 원문과 고지를 실제 빌드에 맞춰 준비하세요.

개발용 Vite·TypeScript·Playwright의 별도 고지와 인증서 번들의 변경도 검사합니다. Playwright의 번들에는 caniuse-lite의 CC BY 4.0 자료가 있으며, proxy-agent-negotiate 1.1.0의 고지는 MIT 선언만 담고 있습니다. 개발 도구까지 배포하려면 해당 저작권 표시와 전문을 확인하고 [Rolldown 추가 고지](https://github.com/rolldown/rolldown/blob/v1.4.0/THIRD-PARTY-LICENSE)도 대조하세요.

## 변경 검사

저장소 루트에서 의존성을 설치하고 다음을 실행하세요.

```sh
npm --prefix frontend run build
.venv/bin/python -m pytest -q tools/test_licenses.py
.venv/bin/python tools/check_licenses.py
```

[검사 도구](../../tools/check_licenses.py)는 잠금 파일, 설치 메타데이터, 고지 내용과 글꼴을 검토한 목록과 비교합니다. 변경이 있으면 원문과 배포 범위를 다시 확인하고 필요한 고지를 먼저 수정하세요. `--show`로 후보 목록을 출력할 수 있습니다. 자동 검사는 코드 내부의 권리 관계나 새 배포 형태를 판정하지 않습니다.