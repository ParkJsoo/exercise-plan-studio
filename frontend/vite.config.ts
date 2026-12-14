import { defineConfig } from "vite";

const proxy = { "/api": process.env.AUDITOR_API_URL ?? "http://127.0.0.1:8002" };

export default defineConfig({
  build: {
    license: {fileName: "licenses/dependencies.md"},
    rolldownOptions: {
      output: {
        comments: { legal: true },
        banner: chunk => chunk.moduleIds.some(id => id.includes("@pdf-lib/standard-fonts/"))
          ? "/*! Modified Adobe Core 14 AFM data converted to compressed JSON and bundled here. See /licenses/MustRead.html and /licenses/pdf-components.txt. */"
          : "",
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
