import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: { proxy: { "/api": "http://localhost:8787" } },
  define: { "process.env.IS_PREACT": JSON.stringify("false") },
  test: { environment: "node" },
});
