import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      // Backend runs on :4000 in dev — see ../backend/.env.example.
      '/api': { target: 'http://localhost:4000', changeOrigin: true },
    },
  },
})
