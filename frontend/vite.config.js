import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    host: "127.0.0.1",
    port: 5173,
    // If an older Vite process owns 5173, use the next available port.
    strictPort: false,
  },
});
