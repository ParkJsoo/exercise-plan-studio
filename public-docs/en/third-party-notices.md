# Third-party software notices

[Project](../../README.en.md) · [All guides](index.md) · [Usage rights](license.md) · [한국어](../ko/third-party-notices.md)

The [inventory](../../third-party/inventory.tsv) lists versions, licenses, distribution scope and integrity values.

## Web distribution

The web bundle contains React, React DOM and Scheduler under the MIT license. Include the generated `frontend/dist/licenses/dependencies.md` with the web distribution. The interface uses system fonts. PDF generation uses pdf-lib 1.17.1 and fontkit 2.0.4 and embeds the original [Pretendard 1.3.9](https://github.com/orioncactus/pretendard/releases/tag/v1.3.9) Regular TTF under SIL OFL 1.1. Include the separate worker report at `frontend/dist/licenses/worker.md` and [supplemental notices](../../frontend/public/licenses/pdf-components.txt) in distributions.

## Server and development tools

The [Python installation list](../../requirements.lock) includes 14 server and eight test-only packages. FastAPI and its dependency Pydantic use MIT. Uvicorn on the server and HTTPX in tests use BSD-3-Clause. Shipping a complete installation includes the test tools. Preserve the matching `.dist-info/licenses/`, additional source notices, applicable licenses and disclaimers when delivering containers, installers or virtual environments. Check optparse in Click, Django-derived types in Uvicorn, Unicode data in idna, native components and the runtime.

[certifi 2026.11.20](https://pypi.org/project/certifi/2026.11.20/) is an MPL-2.0 dependency of HTTPX and httpcore. Providing copies externally has different obligations from internal server use. When providing copies, retain the certificate bundle notices and [MPL-2.0](https://www.mozilla.org/en-US/MPL/2.0/) and preserve recipients’ rights to covered sources and changes. For executable distribution, make the corresponding covered source for that version available in a timely manner and tell recipients how to obtain it. See [Mozilla’s FAQ](https://www.mozilla.org/en-US/MPL/2.0/FAQ/). This repository does not ship a server image or executable.

### Components inside packages

The 101 `cargo` rows come from the CycloneDX inventory shipped by pydantic-core 2.50.5. The 97 `required` and four `excluded` entries reflect upstream classifications. They do not establish exactly which code was linked into a binary. The r-efi alternatives permit a choice of MIT, Apache-2.0 or LGPL. For unicode-ident, review [Unicode-DFS-2016](https://spdx.org/licenses/Unicode-DFS-2016.html) together with the chosen MIT or Apache-2.0 terms. Prepare the applicable license texts and notices for the actual build you distribute.

The checker also tracks changes to separate Vite, TypeScript and Playwright notices and the certificate bundle. Playwright includes CC BY 4.0 material from caniuse-lite. Its entry for proxy-agent-negotiate 1.1.0 contains only an MIT declaration. Before distributing development tools, verify the copyright notice and full terms and check [Rolldown’s additional notices](https://github.com/rolldown/rolldown/blob/v1.4.0/THIRD-PARTY-LICENSE).

## Change detection

Install dependencies and run these commands from the repository root.

```sh
npm --prefix frontend run build
.venv/bin/python -m pytest -q tools/test_licenses.py
.venv/bin/python tools/check_licenses.py
```

The [checker](../../tools/check_licenses.py) compares locks, installed metadata, notices and fonts against the reviewed inventory. For changes, check the upstream terms and distribution scope and update affected notices first. Use `--show` to print a candidate inventory. Automated checks cannot determine rights in incorporated code or evaluate a new distribution model.