import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'node:path'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}', 'tests/unit/**/*.test.ts'],
    // 曾经这里 exclude 了 'src/**/*.test.js' —— 那两个 .js 测试文件里各抄了一份被测
    // 逻辑的副本，测的是副本而不是真实代码，而且 CI 从来没跑过它们。
    // 现在它们已被移植成真正 import 源码的 .ts 测试（rpc2.envelope.test.ts / http.test.ts），
    // 原文件已删除，exclude 也就不需要了。review-2026-07-26
  },
})
