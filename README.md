# 인바디 결과지 확인과 운동 전 상담

[English](README.en.md) · [사용 안내](public-docs/ko/index.md)

본인의 인바디 결과지에서 측정일과 수치를 직접 옮기거나 Mac에서 한국어 InBody270S 결과지를 자동으로 읽을 수 있습니다. 체중과 체지방량을 입력하면 체지방률을 계산합니다. 운동 상담 대상은 만 19–64세입니다.

질문을 직접 고르거나 [선택 기능인 로컬 Qwen3](public-docs/ko/getting-started.md)로 한 문장에서 질문과 관심사, 정정 내용을 찾을 수 있습니다. 인용한 구절을 보고 직접 확인하세요. 기본 설명은 브라우저에서 계산합니다. [로컬 근거 검색](public-docs/ko/body-input.md)을 켜면 검토한 문장별 출처와 검색 순위, 답변을 보류한 이유도 확인할 수 있습니다.

설명만 보고 마쳐도 됩니다. [운동 전 상담](public-docs/ko/intake.md)을 선택하면 목표, 증상과 제한, 최근 운동과 회복, 이번 주 여건을 확인하고 빠진 답변이나 보류 이유를 볼 수 있습니다. 상담을 마치면 [첫 주 제안](public-docs/ko/week.md)에서 같은 방법으로 해 본 운동을 비교하고, 시간과 장비를 바꿔 주간량을 다시 확인할 수 있습니다. 외부 전문가 검증 전인 내부 시제품입니다. [변경 전후를 비교하고 적용한 한 판](public-docs/ko/handoff.md)을 화면과 PDF로 받을 수 있습니다. 기록 관리와 다음 주 생성은 지원하지 않습니다. 체력 평가나 의학적 운동 허가에 사용할 수 없습니다.

이전 화면에서 기록한 시연과 측정 결과입니다. 현재 버전은 체지방률을 자동 계산하며 조작 순서와 횟수가 다릅니다.

[첫 주 조율과 PDF까지 2분 14초 시연](public-docs/media/handoff.mp4) · [결과지 설명 51초 시연](public-docs/media/demo.mp4) · [합성 지면](public-docs/media/sample.png) · [근거 검색 재현과 한계](public-docs/ko/evidence.md)

## 로컬 실행

Node.js 22.12 이상을 준비하고 저장소 루트에서 실행하세요.

```sh
npm --prefix frontend ci
npm --prefix frontend run dev
```

[앱 열기](http://127.0.0.1:5174/) · 직접 입력은 웹 앱만으로 가능합니다. [macOS 자동 읽기](public-docs/ko/getting-started.md)는 요청할 때만 같은 컴퓨터에서 실행됩니다.

입력은 같은 탭에서 새로고침해도 유지됩니다. **처음으로**를 누르면 현재 상담을 지웁니다. 기존 기록이 있다면 브라우저 변경이나 사이트 데이터 삭제 전에 [읽기 전용 내보내기](public-docs/ko/storage.md)를 확인하세요.

[결과지 사용법](public-docs/ko/body-input.md) · [검증](public-docs/ko/validation.md) · [이용 범위](public-docs/ko/license.md) · [제3자 고지](public-docs/ko/third-party-notices.md)
