// Server giả lập Riot API (chỉ để kiểm thử collect.mjs trên máy, không dùng khi chạy thật).
// Chạy: node scripts/mock/server.mjs 8787
import http from 'node:http';
import { makeMatch } from './sim.mjs';

const port = Number(process.argv[2] || 8787);
const PLAYERS = 30;
let calls = 0;

http.createServer((req, res) => {
  calls += 1;
  const url = new URL(req.url, 'http://x');
  const [, host, ...rest] = url.pathname.split('/');
  const p = '/' + rest.join('/');
  const send = (code, body) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(body)); };
  if (req.headers['x-riot-token'] !== 'TEST-KEY') return send(403, { status: { message: 'Forbidden' } });
  if (calls % 97 === 0) { res.writeHead(429, { 'retry-after': '1' }); return res.end('{}'); } // thử nhánh 429

  let m;
  if ((m = p.match(/^\/tft\/league\/v1\/(challenger|grandmaster|master)$/))) {
    const n = m[1] === 'challenger' ? 10 : PLAYERS;
    return send(200, { entries: Array.from({ length: n }, (_, i) => ({ puuid: `${host}-${m[1]}-${i}`, leaguePoints: 1000 - i })) });
  }
  if ((m = p.match(/^\/tft\/match\/v1\/matches\/by-puuid\/([^/]+)\/ids$/))) {
    const count = Number(url.searchParams.get('count') || 20);
    // người chơi cùng server chia sẻ một phần trận (như thật: 8 người/trận)
    const seed = [...m[1]].reduce((s, c) => s + c.charCodeAt(0), 0);
    return send(200, Array.from({ length: count }, (_, i) => `${host.toUpperCase()}_${(seed * 7 + i * 13) % 400}`));
  }
  if ((m = p.match(/^\/tft\/match\/v1\/matches\/([^/]+)$/))) {
    return send(200, makeMatch(m[1], Date.now() - (Number(m[1].split('_')[1]) % 48) * 3600e3));
  }
  send(404, { status: { message: 'Not found' } });
}).listen(port, () => console.log(`Mock Riot API ở http://localhost:${port}`));
