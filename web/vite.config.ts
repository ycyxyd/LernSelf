import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// 开发时把 /api 转给本机的 LernSelf 后端（python -m lernself，默认 8090 端口）
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: { "/api": { target: "http://127.0.0.1:8090", changeOrigin: false } },
  },
  build: { target: "es2021", sourcemap: false, chunkSizeWarningLimit: 700 },
});
