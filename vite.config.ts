import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const MATHJAX = [
  "mathjax-full/js/mathjax.js",
  "mathjax-full/js/input/tex.js",
  "mathjax-full/js/output/svg.js",
  "mathjax-full/js/adaptors/liteAdaptor.js",
  "mathjax-full/js/handlers/html.js",
  "mathjax-full/js/input/tex/base/BaseConfiguration.js",
  "mathjax-full/js/input/tex/ams/AmsConfiguration.js",
      "mathjax-full/js/input/tex/textmacros/TextMacrosConfiguration.js",
];

export default defineConfig({
  plugins: [react()],
  server: { proxy: { "/api": `http://127.0.0.1:${Number(process.env.PROF_IA_API_PORT) || 8788}` } },
  define: { "process.env.IS_PREACT": JSON.stringify("false") },
  optimizeDeps: { include: MATHJAX },
});
