// Zero-dependency HTTP server: dashboard UI + JSON report API.
import { createServer } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from './config.js';
import { getTokenData } from './coingecko.js';
import { buildReport } from './scoring.js';
import { listSamples } from './sampleData.js';

const publicDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml' };

function sendJson(res, status, obj) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(obj, null, 2));
}

export const server = createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${config.port}`);
  try {
    if (url.pathname === '/api/health') {
      return sendJson(res, 200, { ok: true, mode: config.demoMode ? 'demo' : 'live' });
    }
    if (url.pathname === '/api/samples') {
      return sendJson(res, 200, { samples: listSamples() });
    }
    if (url.pathname === '/api/report') {
      const address = (url.searchParams.get('address') || '').trim();
      if (!address) return sendJson(res, 400, { error: 'Missing ?address=<solana mint address>' });
      const data = await getTokenData(address);
      return sendJson(res, 200, buildReport(data));
    }
    // Static dashboard
    const rel = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
    const file = join(publicDir, rel);
    if (!file.startsWith(publicDir) || !existsSync(file)) {
      res.writeHead(404, { 'content-type': 'text/plain' });
      return res.end('Not found');
    }
    res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream' });
    return res.end(readFileSync(file));
  } catch (err) {
    return sendJson(res, 502, { error: String(err.message || err) });
  }
});

// Vercel detects src/server.js as a function entrypoint and requires a default export.
export default server;

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  server.listen(config.port, () => {
  console.log(`Solana Token Diligence dashboard: http://localhost:${config.port}`);
  console.log(`Mode: ${config.demoMode ? 'DEMO (sample data — set COINGECKO_API_KEY for live)' : 'LIVE (CoinGecko API + Solana RPC)'}`);
  });
}
