import { fileURLToPath } from 'node:url';
import { defineConfig } from "vite";

const api = process.env.AUDITOR_API_URL ?? "http://127.0.0.1:8002";
const localApi = /^http:\/\/(?:127\.0\.0\.1|localhost|\[::1\])(?::\d+)?\/?$/.test(api);
const proxy = {
  "/api/v1/consultation": localApi ? api : "http://127.0.0.1:8002",
  "/api": api,
};

export default defineConfig({
  resolve: {
    alias: [{
      find: /^@pdf-lib\/standard-fonts$/,
      replacement: fileURLToPath(new URL('./src/studio/embeddedFontsOnly.ts', import.meta.url)),
    }],
  },
  build: {
    license: {fileName: "licenses/dependencies.md"},
    rolldownOptions: {
      output: {
        comments: { legal: true },
        codeSplitting: {
          groups: [
            { name: "plan-model", test: /src[\\/]studio[\\/]plan[\\/]/ },
            { name: "fontkit", test: /node_modules[\\/]fontkit[\\/]/ },
          ],
        },
      },
    },
  },
  server: { host: "127.0.0.1", port: 5174, strictPort: true, proxy },
  preview: { host: "127.0.0.1", port: 5174, strictPort: true, proxy },
});
