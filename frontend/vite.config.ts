import { fileURLToPath } from "node:url";
import { defineConfig } from 'vite';

const api = process.env.AUDITOR_API_URL ?? 'http://127.0.0.1:8002';
if (!/^http:\/\/(?:127\.0\.0\.1|localhost|\[::1\])(?::\d+)?\/?$/.test(api)) {
  throw new Error('결과지 API는 로컬 주소만 사용할 수 있습니다.');
}
const server = { host: '127.0.0.1', port: 5174, strictPort: true,
  fs: { allow: ['.', fileURLToPath(new URL('../shared/intent.json', import.meta.url)),
    fileURLToPath(new URL('../shared/claims.json', import.meta.url))] },
  proxy: { '/api/v1/body-input/read': api, '/api/v1/report/intent': api, '/api/v1/report/evidence': api, '/api/v1/report/compare': api } };

export default defineConfig({
  build: {
    license: { fileName: 'licenses/dependencies.md' },
    rolldownOptions: {
      input: ['index.html', 'export.html'],
      output: { comments: { legal: true } },
    },
  },
  server,
  preview: server,
});
