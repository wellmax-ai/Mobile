import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import basicSsl from '@vitejs/plugin-basic-ssl'

// WM_HTTPS=1 → chạy dev server bằng HTTPS tự ký (cần cho iPhone/iPad test camera + GPS,
// vì Safari chỉ cho phép getUserMedia/geolocation trên HTTPS).
const useHttps = process.env.WM_HTTPS === '1'

// API dev chạy ở http://localhost:54723 (Kestrel). Dev server proxy /api, /uploads, /hubs
// để app gọi cùng origin ⇒ không vướng CORS và không cần cài chứng chỉ API trên điện thoại.
const apiTarget = process.env.WM_API_TARGET || 'http://localhost:54723'

export default defineConfig({
  plugins: [react(), ...(useHttps ? [basicSsl()] : [])],
  server: {
    host: true,
    port: 5180,
    https: useHttps,
    watch: {
      ignored: [
        '**/android/**',
        '**/ios/**',
        '**/dist/**',
        '**/src/data/vn_locations.json',
        '**/Wellmax App Mobile.png',
        '**/*.jks',
        '**/keystore/**'
      ]
    },
    proxy: {
      '/api': { target: apiTarget, changeOrigin: true },
      '/uploads': { target: apiTarget, changeOrigin: true },
      '/hubs': { target: apiTarget, changeOrigin: true, ws: true }
    }
  },
  build: { outDir: 'dist', sourcemap: false }
})
