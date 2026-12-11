import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  // GitHub Pages serves the app under /<repo>/ (set by the deploy workflow).
  base: process.env.BASE_PATH ?? '/',
  // The API (FastAPI, see ../api) runs on :8000 in development.
  server: {
    proxy: { '/api': 'http://localhost:8000' },
  },
})
