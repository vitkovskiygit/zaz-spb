import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  base: '/',
  // server.js проксирует статику на порт 4173 (VITE_PORT)
  server: { port: 4173, strictPort: true },
  preview: { port: 4173, strictPort: true },
})