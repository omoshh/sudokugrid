import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  // the API has no CORS, so the dev server forwards /api to it
  server: { proxy: { '/api': 'http://localhost:8000' } },
})
