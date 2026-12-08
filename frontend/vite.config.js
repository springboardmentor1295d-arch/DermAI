import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// The backend allows the origins http://localhost:5173 and http://127.0.0.1:5173 (CORS_ORIGINS),
// so keep this port. If you change it, change CORS_ORIGINS in the backend too.
export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    port: 5173,
    strictPort: true,
    proxy: {
      "/api": {
        target: "http://127.0.0.1:8000",
        changeOrigin: true,
      },
      "/health": {
        target: "http://127.0.0.1:8000",
        changeOrigin: true,
      },
    },
  },
});
