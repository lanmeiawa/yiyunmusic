/**
 * 手机 / 平板端独立构建配置
 *
 * 产物直接进 dist-mobile，给 Capacitor 当 webDir 用；
 * base 设为相对路径，Capacitor 的 https://localhost 自定义 scheme 下才能正确取到资源。
 */
import { resolve } from 'path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import type { Plugin } from 'vite'

/** 产物要叫 index.html（Capacitor 的 webDir 入口），源文件仍叫 mobile.html */
function renameToIndex(): Plugin {
  return {
    name: 'rename-mobile-html-to-index',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const key = Object.keys(bundle).find((k) => k.endsWith('mobile.html'))
      if (key) bundle[key].fileName = 'index.html'
    }
  }
}

export default defineConfig({
  root: resolve(__dirname, 'src/renderer'),
  base: './',
  plugins: [react(), renameToIndex()],
  resolve: {
    alias: {
      '@': resolve(__dirname, 'src/renderer/src')
    }
  },
  build: {
    outDir: '../../dist-mobile',
    emptyOutDir: true,
    target: 'chrome110',
    reportCompressedSize: false,
    rollupOptions: {
      input: {
        index: resolve(__dirname, 'src/renderer/mobile.html')
      }
    }
  }
})
