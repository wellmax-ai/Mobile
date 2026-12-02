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
  // Cho phép chạy 2 dev server song song (LAN HTTPS + tunnel HTTP) mà không giẫm cache của nhau.
  cacheDir: process.env.WM_CACHE_DIR || 'node_modules/.vite',
  server: {
    host: true,
    port: 5180,
    https: useHttps,
    // Cho phép tunnel HTTPS thật (ngrok/cloudflared) khi test camera trên iPhone:
    // iOS chặn getUserMedia với chứng chỉ tự ký nên phải mở qua domain có cert tin cậy.
    allowedHosts: ['.ngrok-free.app', '.ngrok.io', '.trycloudflare.com', '.loca.lt'],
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
