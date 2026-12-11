import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";
import type { ProxyOptions } from "vite";

export function simulateNetworkError(
  _timeout: number,
): ProxyOptions["configure"] {
  return (proxy, _options) => {
    proxy.on("proxyReq", (proxyReq, _req, res) => {
      setTimeout(() => {
        // Destroy the socket connection to the browser
        res.socket?.destroy(new Error("simulated network error"));

        // Also clean up the backend connection
        proxyReq.socket?.destroy();
      }, 2000);
    });
  };
}

const proxyTarget = "http://localhost:3001";

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  server: {
    port: process.env.PORT ? Number.parseInt(process.env.PORT) : 3000,
    proxy: {
      // Oxygen: report pages (and their PDF/PPTX downloads) are served by the
      // agent. In production the agent fronts this app on :8000; in dev we
      // open :3000 directly, so forward them. Dev server only.
      "/report": {
        target: "http://localhost:8000",
        changeOrigin: true,
      },
      "/api/chat": {
        target: proxyTarget,
        changeOrigin: true,
        // Uncomment this to test situations where the stream will time out.
        // configure: simulateNetworkError(2000),
      },
      "/api": {
        target: process.env.BACKEND_URL || "http://localhost:3001",
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: "dist",
    sourcemap: false,
    rollupOptions: {
      // Oxygen (ISS-13): each icon file sets `X.displayName = ...` at the top
      // level, which the bundler treats as a side effect, so all 446 icons were
      // bundled though the app uses about 20. Icon files have no real side
      // effects, so unused ones can be dropped.
      treeshake: {
        moduleSideEffects: (id) => !/[\\/]src[\\/]components[\\/]icons[\\/]/.test(id),
      },
    },
  },
});
