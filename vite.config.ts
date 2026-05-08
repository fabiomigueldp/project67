import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    proxy: {
      '/api/stt': {
        target: 'https://api.x.ai',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/stt/, '/v1/stt'),
        configure: (proxy) => {
          proxy.on('proxyReq', (proxyReq, req) => {
            const url = new URL(req.url || '', `http://${req.headers.host}`)
            const key = url.searchParams.get('key') || process.env.XAI_API_KEY
            if (key) proxyReq.setHeader('Authorization', `Bearer ${key}`)
          })
        },
      },
      '/api/stt-stream': {
        target: 'wss://api.x.ai',
        changeOrigin: true,
        ws: true,
        rewrite: (path) => path.replace(/^\/api\/stt-stream/, '/v1/stt'),
        configure: (proxy) => {
          proxy.on('proxyReqWs', (proxyReq, req) => {
            const url = new URL(req.url || '', `http://${req.headers.host}`)
            const key = url.searchParams.get('key') || process.env.XAI_API_KEY
            if (key) proxyReq.setHeader('Authorization', `Bearer ${key}`)
          })
        },
      },
    },
  },
})
