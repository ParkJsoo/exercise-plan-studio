# 제3자 소프트웨어와 글꼴 고지

[운동계획 스튜디오](../../README.md) · [English](../en/third-party-notices.md)

제3자 자료의 저작권은 각 권리자에게 있습니다. 아래 조건은 해당 구성요소에 적용됩니다. [버전별 목록](../../third-party/inventory.tsv)에 npm 101개와 Python 22개의 버전, 라이선스 선언, 직접·간접 관계와 배포 범위를 기록합니다. 선언 외에 구성요소 내부의 별도 고지도 적용될 수 있습니다.

## 웹 배포

프로덕션 빌드는 npm 패키지 19개를 포함합니다. **배포할 때 `frontend/dist/licenses/` 전체를 JS·글꼴과 함께 제공하세요.** 압축하거나 CDN으로 옮길 때도 다음 세 파일을 유지하세요.

- `dependencies.md`는 Vite가 생성합니다. React, React DOM, scheduler 등 MIT 본문, @swc/helpers의 Apache-2.0 전문, tslib의 0BSD 등이 포함됩니다.
- [pdf-components.txt](../../frontend/public/licenses/pdf-components.txt)는 글꼴과 PDF 관련 추가 고지입니다. fontkit, brotli, dfa의 MIT 고지와 Google Brotli 디코더 및 PDF.js 계열 코드의 Apache-2.0 표시를 포함합니다. [pako 1.0.11](https://github.com/nodeca/pako/tree/1.0.11/lib/zlib)은 일반 MIT 고지와 내부 zlib 이식 코드 고지를 모두 유지하세요. tiny-inflate의 tinf, HarfBuzz, Unicode·ICU, base64-arraybuffer, PDFKit, afm의 관련 표시도 수록했습니다.
- [MustRead.html](../../frontend/public/licenses/MustRead.html)은 Adobe Core 14 글꼴 메트릭의 동봉 문서입니다. [상위 패키지](https://github.com/Hopding/standard-fonts)는 메트릭을 변환·압축합니다. 웹 번들에 변경 사실과 파일 위치를 표시합니다. 해당 메트릭은 한글 본문 글꼴과 별개입니다.

[버전과 원본 해시](../../frontend/src/studio/fonts/SOURCE.txt)를 확인하세요. [Pretendard 1.3.9](https://github.com/orioncactus/pretendard/releases/tag/v1.3.9) Regular·Bold는 원본 TTF로 배포되며 PDF에 포함됩니다. [D2Coding 1.3.2](https://github.com/naver/d2-coding-font/releases/tag/VER1.3.2) 두 파일은 저장소에만 남아 있습니다. 두 글꼴 모두 [SIL OFL 1.1](https://openfontlicense.org/open-font-license-official-text/)에 따라 상용 소프트웨어에 동봉하거나 [PDF에 내장](https://openfontlicense.org/ofl-faq/)할 수 있습니다. 글꼴만 따로 판매하지 마세요. 글꼴 파일을 재배포할 때 저작권 표시와 OFL을 유지하고 변경 시 예약 이름 조건을 지키세요. 문서 자체에 OFL을 적용할 필요는 없습니다.

## 서버와 개발 도구

[Python 설치 목록](../../requirements.lock)은 서버 17개와 테스트 전용 5개입니다. 서버에서 직접 사용하는 FastAPI·Pydantic은 MIT, HTTPX·Uvicorn은 BSD-3-Clause입니다. 이 목록을 모두 설치한 환경을 넘기면 테스트 도구도 포함됩니다. 컨테이너, 설치 프로그램, 가상환경을 전달할 때 해당 버전의 `.dist-info/licenses/`, 소스 내 별도 고지와 필요한 라이선스·면책문을 보존하세요. Click의 optparse, Uvicorn의 Django 유래 타입, idna의 Unicode 자료와 네이티브 모듈 및 런타임도 확인하세요.

[certifi 2026.11.20](https://pypi.org/project/certifi/2026.11.20/)은 HTTPX와 httpcore가 사용하는 MPL-2.0 구성요소입니다. 서비스 운영 중 서버 내부에서만 사용할 때와 외부에 사본을 제공할 때의 조건이 다릅니다. 사본 제공 시 인증서 번들 관련 고지와 [MPL-2.0](https://www.mozilla.org/en-US/MPL/2.0/)을 유지하고 적용 대상 소스와 변경분에 대한 권리를 보존하세요. 실행 형태로 제공한다면 수령자가 해당 버전의 적용 대상 소스를 적시에 구할 수 있게 하고 방법을 알려야 합니다. [Mozilla 설명](https://www.mozilla.org/en-US/MPL/2.0/FAQ/)을 참고하세요. 이 저장소는 서버 이미지나 실행 파일을 배포하지 않습니다.

npm 개발용 81개에는 Lightning CSS와 플랫폼별 MPL-2.0 패키지가 있습니다. 현재 웹 번들에는 포함되지 않습니다. unicode-trie 아래의 pako 0.2.9도 현재 번들에서 제외됩니다. 개발 환경이나 브라우저 바이너리, 빌드 도구를 별도 제공할 때는 그 배포본을 다시 확인하세요.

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
