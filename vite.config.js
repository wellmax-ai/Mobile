import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    port: 5180,
    watch: { ignored: ['**/android/**', '**/ios/**', '**/dist/**', '**/src/data/vn_locations.json'] }
  },
  build: { outDir: 'dist', sourcemap: false }
})
