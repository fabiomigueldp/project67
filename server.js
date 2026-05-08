import express from 'express';
import { createProxyMiddleware } from 'http-proxy-middleware';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;

// Proxy REST STT
app.use('/api/stt', createProxyMiddleware({
  target: 'https://api.x.ai',
  changeOrigin: true,
  pathRewrite: { '^/api/stt': '/v1/stt' },
  onProxyReq: (proxyReq, req) => {
    const url = new URL(req.url || '', `http://${req.headers.host}`);
    const key = url.searchParams.get('key') || process.env.XAI_API_KEY;
    if (key) proxyReq.setHeader('Authorization', `Bearer ${key}`);
  },
}));

// Proxy WebSocket STT
const wsProxy = createProxyMiddleware({
  target: 'wss://api.x.ai',
  changeOrigin: true,
  ws: true,
  pathRewrite: { '^/api/stt-stream': '/v1/stt' },
  onProxyReqWs: (proxyReq, req) => {
    const url = new URL(req.url || '', `http://${req.headers.host}`);
    const key = url.searchParams.get('key') || process.env.XAI_API_KEY;
    if (key) proxyReq.setHeader('Authorization', `Bearer ${key}`);
  },
});

app.use('/api/stt-stream', wsProxy);

// Serve static files from dist
app.use(express.static(path.join(__dirname, 'dist')));

// SPA fallback
app.use((_req, res) => {
  res.sendFile(path.join(__dirname, 'dist', 'index.html'));
});

const server = app.listen(PORT, () => {
  console.log(`echo.stt server running at http://localhost:${PORT}`);
});

server.on('upgrade', wsProxy.upgrade);
