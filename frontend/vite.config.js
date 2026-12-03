import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  // the API has no CORS, so the dev server forwards /api to it
  // API_URL is set in docker-compose.yml, where the API is the "api" service
  server: { proxy: { '/api': process.env.API_URL ?? 'http://localhost:8000' } },
})
