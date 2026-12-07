// Serves the repository from disk to Playwright pages at http://site.test/ (no web server process).
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
export const BASE = 'http://site.test';
export async function serveRepo(context, root) {
  await context.route(BASE + '/**', async route => {
    let p = decodeURIComponent(new URL(route.request().url()).pathname);
    if (p.endsWith('/')) p += 'index.html';
    const file = normalize(join(root, p));
    if (!file.startsWith(normalize(root))) return route.fulfill({ status: 403, body: 'no' });
    try { const body = await readFile(file); await route.fulfill({ status: 200, body, contentType: TYPES[extname(file)] || 'application/octet-stream' }); }
    catch { await route.fulfill({ status: 404, body: 'not found' }); }
  });
  // anything else (fonts, external links) is blocked so tests never touch the internet
  await context.route(u => !u.href.startsWith(BASE), r => r.abort());
}
