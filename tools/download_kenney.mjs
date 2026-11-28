// Download Kenney CC0 asset packs by slug, with session cookie + referer.
import https from 'node:https';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const jar = new Map(); // domain -> {name: value}

function req(url, opts = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const mod = u.protocol === 'https:' ? https : http;
    const headers = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', ...(opts.headers || {}) };
    const cookies = [...jar.entries()].map(([, c]) => Object.entries(c).map(([k, v]) => `${k}=${v}`).join('; ')).join('; ');
    if (cookies) headers['Cookie'] = cookies;
    const r = mod.request(u, { method: opts.method || 'GET', headers }, (res) => {
      // capture cookies
      const setCookies = res.headers['set-cookie'];
      if (setCookies) {
        for (const sc of setCookies) {
          const m = sc.match(/^([^=;]+)=([^;]*)/);
          if (m) {
            const domain = u.hostname;
            if (!jar.has(domain)) jar.set(domain, {});
            jar.get(domain)[m[1]] = m[2];
          }
        }
      }
      if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
        res.resume();
        resolve(req(new URL(res.headers.location, url).toString(), opts));
        return;
      }
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve({ status: res.statusCode, buf: Buffer.concat(chunks), headers: res.headers }));
    });
    r.on('error', reject);
    r.setTimeout(60000, () => r.destroy(new Error('timeout')));
    r.end();
  });
}

function downloadTo(url, dest) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const mod = u.protocol === 'https:' ? https : http;
    const r = mod.get(u, { headers: { 'User-Agent': 'Mozilla/5.0' } }, (res) => {
      if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
        res.resume();
        downloadTo(new URL(res.headers.location, url).toString(), dest).then(resolve, reject);
        return;
      }
      if (res.statusCode !== 200) { res.resume(); reject(new Error('HTTP ' + res.statusCode)); return; }
      const ws = fs.createWriteStream(dest);
      res.pipe(ws);
      ws.on('finish', () => ws.close(() => resolve(dest)));
      ws.on('error', reject);
    });
    r.on('error', reject);
    r.setTimeout(120000, () => r.destroy(new Error('timeout')));
  });
}

const outDir = process.argv[2] || 'assets/_raw';
fs.mkdirSync(outDir, { recursive: true });
const slugs = process.argv.slice(3);

for (const slug of slugs) {
  const pageUrl = `https://kenney.nl/assets/${slug}`;
  const id = Buffer.from('assets/' + slug).toString('hex');
  try {
    // 1. visit page to get session cookie
    await req(pageUrl);
    // 2. request signed link with referer
    const linkResp = await req('https://kenney.nl/download-link/' + id, {
      headers: { Referer: pageUrl, Origin: 'https://kenney.nl', Accept: 'application/json' },
    });
    const text = linkResp.buf.toString('utf8');
    let json;
    try { json = JSON.parse(text); } catch { json = {}; }
    if (!json.url) {
      console.log(`[skip] ${slug}: ${text.slice(0, 140)}`);
      continue;
    }
    const dest = path.join(outDir, slug + '.zip');
    await downloadTo(json.url, dest);
    console.log(`[ok] ${slug} -> ${dest} (${(fs.statSync(dest).size / 1024).toFixed(0)} kB)`);
  } catch (e) {
    console.log(`[err] ${slug}: ${e.message}`);
  }
}
