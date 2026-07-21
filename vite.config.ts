import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'node:path'

const apiTarget = process.env.VITE_API_TARGET || 'http://127.0.0.1:25774'
const apiOrigin = new URL(apiTarget).origin

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  build: {
    target: 'es2022',
    cssCodeSplit: true,
    // 显式关闭 sourcemap（review-2026-07-21 F4）：默认虽为 false，
    // 但显式声明可防止后续误改导致生产源码泄漏。
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks(id) {
          const normalizedId = id.replaceAll("\\", "/")

          if (!normalizedId.includes("/node_modules/")) {
            return
          }
          if (normalizedId.includes("/node_modules/@xterm/")) {
            return 'vendor-xterm'
          }
          if (
            normalizedId.includes("/node_modules/react-router/") ||
            normalizedId.includes("/node_modules/react-router-dom/") ||
            normalizedId.includes("/node_modules/@remix-run/router/")
          ) {
            return 'vendor-router'
          }
          if (
            normalizedId.includes("/node_modules/react/") ||
            normalizedId.includes("/node_modules/react-dom/") ||
            normalizedId.includes("/node_modules/scheduler/")
          ) {
            return 'vendor-react'
          }

          return 'vendor'
        },
      },
    },
  },
  server: {
    proxy: {
      '/api': {
        target: apiTarget,
        changeOrigin: true,
        ws: true,
        configure: (proxy) => {
          proxy.on('proxyReqWs', (proxyReq) => {
            proxyReq.setHeader('Origin', apiOrigin)
          })
        },
      },
      '/themes': {
        target: apiTarget,
        changeOrigin: true,
      },
    },
  },
})
