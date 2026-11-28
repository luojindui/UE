// Fetch a Kenney asset page and print the direct .zip download URL(s).
import https from 'node:https';
import http from 'node:http';

function get(url) {
  return new Promise((resolve, reject) => {
    const mod = url.startsWith('https') ? https : http;
    const req = mod.get(url, { headers: { 'User-Agent': 'Mozilla/5.0' } }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.resume();
        resolve(get(new URL(res.headers.location, url).toString()));
        return;
      }
      let data = '';
      res.setEncoding('utf8');
      res.on('data', (c) => (data += c));
      res.on('end', () => resolve({ status: res.statusCode, body: data, finalUrl: res.responseUrl || url }));
    });
    req.on('error', reject);
    req.setTimeout(30000, () => req.destroy(new Error('timeout')));
  });
}

const slug = process.argv[2] || 'tiny-dungeon';
const url = `https://kenney.nl/assets/${slug}`;
try {
  const { status, body, finalUrl } = await get(url);
  console.log(`status=${status} final=${finalUrl} bytes=${body.length}`);
  const zips = [...body.matchAll(/https:\/\/kenney\.nl\/media\/pages\/assets\/[^"'\s)]+?\.zip/g)].map(m => m[0]);
  const interesting = [...body.matchAll(/(?:href|src|data-[a-z-]+)=["']([^"']+)["']/g)].map(m => m[1]).filter(x => /media|zip|download/i.test(x));
  console.log('INTERESTING:');
  for (const u of [...new Set(interesting)]) console.log('  ' + u);
  const uniq = [...new Set(zips)];
  console.log('ZIP URLs:');
  for (const z of uniq) console.log('  ' + z);
  if (!uniq.length) {
    // also try relative /media/... paths
    const rel = [...body.matchAll(/\/media\/pages\/assets\/[^"'\s)]+?\.zip/g)].map(m => m[0]);
    for (const r of [...new Set(rel)]) console.log('  REL ' + r);
  }
  let idx = body.indexOf('function initiateDownload');
  if (idx >= 0) console.log('SCRIPT:\n' + body.slice(idx, idx + 2500));
} catch (e) {
  console.error('ERROR', e.message);
  process.exit(1);
}
