import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// The API (FastAPI, see ../api) runs on :8000 in development.
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: { '/api': 'http://localhost:8000' },
  },
})
