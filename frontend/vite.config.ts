import { fileURLToPath } from "node:url";
import { readFileSync, readdirSync } from 'node:fs';
import { defineConfig } from 'vite';

const api = process.env.AUDITOR_API_URL ?? 'http://127.0.0.1:8002';
if (!/^http:\/\/(?:127\.0\.0\.1|localhost|\[::1\])(?::\d+)?\/?$/.test(api)) {
  throw new Error('결과지 API는 로컬 주소만 사용할 수 있습니다.');
}
const server = { host: '127.0.0.1', port: 5174, strictPort: true,
  fs: { allow: ['.', fileURLToPath(new URL('../shared/adjust.json', import.meta.url)), fileURLToPath(new URL('../shared/intent.json', import.meta.url)),
    fileURLToPath(new URL('../shared/claims.json', import.meta.url))] },
  proxy: { '/api/v1/body-input/read': api, '/api/v1/report/intent': api, '/api/v1/report/evidence': api, '/api/v1/report/compare': api, '/api/v1/report/adjust': api } };

export default defineConfig({
  // Vite's main license report omits the separate worker bundle.
  worker: { plugins: () => [{
    name: 'worker-notices',
    generateBundle(_, bundle) {
      const paths = new Set<string>();
      for (const chunk of Object.values(bundle)) if(chunk.type==='chunk') {
        for(const id of chunk.moduleIds) {
          const path=id.match(/^([^\0]+\/node_modules\/(?:@[^/]+\/)?[^/]+)\//)?.[1];
          if(path) paths.add(path);
        }
      }
      const source=Array.from(paths).sort().map(path=>{
        const {name,version,license}=JSON.parse(readFileSync(path+'/package.json','utf8'));
        const file=readdirSync(path).find(f=>/^license(\.|$)/i.test(f));
        return '## '+name+' - '+version+' ('+license+')\n\n'+
          (file?readFileSync(path+'/'+file,'utf8').trim():'See pdf-components.txt.');
      }).join('\n\n');
      this.emitFile({type:'asset',fileName:'licenses/worker.md',source});
    }
  }] },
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
