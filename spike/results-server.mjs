// Tiny results sink for the playback spike. POST /result appends one JSON line per probe.
import { createServer } from 'node:http';
import { appendFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = join(dirname(fileURLToPath(import.meta.url)), 'results');
mkdirSync(dir, { recursive: true });
const PORT = Number(process.env.PORT || 8787);

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

createServer((req, res) => {
  if (req.method === 'OPTIONS') return res.writeHead(204, cors).end();
  if (req.method === 'GET' && req.url === '/') return res.writeHead(200, cors).end('ok');
  if (req.method === 'POST' && req.url === '/result') {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      const file = join(dir, `${new Date().toISOString().slice(0, 10)}.jsonl`);
      appendFileSync(file, body.replace(/\n/g, ' ') + '\n');
      let probe = '?';
      try { probe = JSON.parse(body).probe; } catch {}
      console.log(new Date().toISOString().slice(11, 19), probe);
      res.writeHead(204, cors).end();
    });
    return;
  }
  res.writeHead(404, cors).end();
}).listen(PORT, '0.0.0.0', () => console.log(`results server on :${PORT} → ${dir}`));
