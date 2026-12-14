# Third-party software and font notices

[Exercise Plan Studio](../../README.en.md) · [한국어](../ko/third-party-notices.md)

Third-party materials remain the property of their respective rights holders. These terms apply to the individual components. The [versioned inventory](../../third-party/inventory.tsv) lists 101 npm and 22 Python entries, their declared licenses, direct or transitive relationships and distribution scope. Incorporated material can carry additional notices.

## Web distribution

The production build includes 19 npm packages. **Ship the entire `frontend/dist/licenses/` directory alongside the JavaScript and fonts.** Preserve these three files when compressing assets or deploying through a CDN.

- Vite generates `dependencies.md`. It contains MIT texts for React, React DOM, scheduler and others, the full Apache-2.0 license under @swc/helpers and the 0BSD terms for tslib.
- [pdf-components.txt](../../frontend/public/licenses/pdf-components.txt) adds font and PDF notices. It covers MIT terms for fontkit, brotli and dfa and Apache-2.0 notices for the Google Brotli decoder and PDF.js-derived code. Retain both the MIT notice and the internal zlib port notice for [pako 1.0.11](https://github.com/nodeca/pako/tree/1.0.11/lib/zlib). Notices also cover tinf in tiny-inflate, HarfBuzz, Unicode and ICU, base64-arraybuffer, PDFKit and afm.
- [MustRead.html](../../frontend/public/licenses/MustRead.html) accompanies the Adobe Core 14 font metrics. The [upstream package](https://github.com/Hopding/standard-fonts) converts and compresses the metrics. The web bundle identifies this change and points to the accompanying files. These metrics are separate from the Korean text fonts.

See the [versions and original hashes](../../frontend/src/studio/fonts/SOURCE.txt). The original [Pretendard 1.3.9](https://github.com/orioncactus/pretendard/releases/tag/v1.3.9) Regular and Bold TTFs ship with the web app and are embedded in PDFs. The two [D2Coding 1.3.2](https://github.com/naver/d2-coding-font/releases/tag/VER1.3.2) files remain in the source tree only. Both families use [SIL OFL 1.1](https://openfontlicense.org/open-font-license-official-text/), which permits bundling with commercial software and [PDF embedding](https://openfontlicense.org/ofl-faq/). Do not sell the fonts on their own. Retain copyright notices and the OFL when redistributing font files and observe reserved names when modifying fonts. The document itself need not use the OFL.

## Server and development tools

The [Python installation list](../../requirements.lock) includes 17 server and five test-only packages. Direct server dependencies are FastAPI and Pydantic under MIT and HTTPX and Uvicorn under BSD-3-Clause. Shipping a complete installation includes the test tools. Preserve the matching `.dist-info/licenses/`, additional source notices, applicable licenses and disclaimers when delivering containers, installers or virtual environments. Check optparse in Click, Django-derived types in Uvicorn, Unicode data in idna, native components and the runtime.

[certifi 2026.11.20](https://pypi.org/project/certifi/2026.11.20/) is an MPL-2.0 dependency of HTTPX and httpcore. Providing copies externally has different obligations from internal server use. When providing copies, retain the certificate bundle notices and [MPL-2.0](https://www.mozilla.org/en-US/MPL/2.0/) and preserve recipients’ rights to covered sources and changes. For executable distribution, make the corresponding covered source for that version available in a timely manner and tell recipients how to obtain it. See [Mozilla’s FAQ](https://www.mozilla.org/en-US/MPL/2.0/FAQ/). This repository does not ship a server image or executable.

The 81 development npm entries include Lightning CSS and its platform packages under MPL-2.0. They are absent from the current web bundle, as is pako 0.2.9 nested under unicode-trie. Review any separate distribution of developer environments, browser binaries or build tools.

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
