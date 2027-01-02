import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import { tanstackRouter } from '@tanstack/router-plugin/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { mockApi } from './mock/plugin.ts'

const { API_URL } = process.env

export default defineConfig({
  plugins: [tanstackRouter({ target: 'react', autoCodeSplitting: true }), react(), tailwindcss(), ...(API_URL ? [] : [mockApi()])],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  server: {
    // Files written by the checks, the recordings and the drafts are no part of the application, so they may not reload it.
    watch: { ignored: ['**/.react-quality-test-*/**', '**/reports/**', '**/tmp/**', '**/quality/**'] },
    ...(API_URL && { proxy: { '/api': { target: API_URL, changeOrigin: true, rewrite: (path: string) => path.replace(/^\/api/, '') } } }),
  },
})
