#!/usr/bin/env node
// Dev tool: talk to the app on the TV over the Chrome DevTools Protocol (debug port 9998).
// Usage:
//   node scripts/tv-cdp.mjs eval "<js expression>"     → prints the JSON result
//   node scripts/tv-cdp.mjs shot out.png               → screenshot of the app
//   node scripts/tv-cdp.mjs keys 39 39 13              → dispatch keydown/keyup by keyCode (200 ms apart)
// TV address: TV_HOST env var, else "tvHost" in config.local.json. APP_TITLE (default "IPTV").
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const local = existsSync('config.local.json') ? JSON.parse(readFileSync('config.local.json', 'utf8')) : {};
const host = process.env.TV_HOST || local.tvHost;
if (!host) { console.error('Set TV_HOST or "tvHost" in config.local.json (see config.example.json).'); process.exit(1); }
const title = process.env.APP_TITLE || 'IPTV';
const [cmd, ...args] = process.argv.slice(2);
setTimeout(() => { console.error('timeout talking to the TV'); process.exit(2); }, Number(process.env.CDP_TIMEOUT || 20000)).unref();

const pages = await (await fetch(`http://${host}:9998/json`)).json();
const page = pages.find((p) => p.type === 'page' && p.title === title) || pages.find((p) => p.url.includes('com.alex.iptv/'));
if (!page) { console.error('app page not found; is the app running and was ares-inspect started once?'); process.exit(1); }

const ws = new WebSocket(page.webSocketDebuggerUrl);
let id = 0;
const pending = new Map();
ws.onmessage = (m) => {
  const msg = JSON.parse(m.data);
  if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
};
const send = (method, params = {}) => new Promise((resolve) => { const i = ++id; pending.set(i, resolve); ws.send(JSON.stringify({ id: i, method, params })); });
await new Promise((r) => (ws.onopen = r));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

if (cmd === 'eval') {
  const r = await send('Runtime.evaluate', { expression: args.join(' '), returnByValue: true, awaitPromise: true });
  console.log(JSON.stringify(r.result?.result?.value ?? r.result, null, 2));
} else if (cmd === 'shot') {
  const r = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(args[0] || 'shot.png', Buffer.from(r.result.data, 'base64'));
  console.log('saved', args[0] || 'shot.png');
} else if (cmd === 'keys') {
  for (const k of args) {
    const code = Number(k);
    for (const type of ['keydown', 'keyup']) {
      await send('Runtime.evaluate', {
        expression: `document.dispatchEvent(new KeyboardEvent('${type}', { keyCode: ${code}, which: ${code}, bubbles: true }))`,
      });
    }
    await sleep(Number(process.env.KEY_DELAY || 200));
  }
  console.log('sent', args.join(' '));
} else {
  console.error('usage: eval <expr> | shot <file> | keys <codes...>');
}
ws.close();
