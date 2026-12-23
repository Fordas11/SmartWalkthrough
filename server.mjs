// Zero-dependency static file server for the prototype.
// Usage: node server.mjs [port]
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, posix, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('.', import.meta.url)));
const port = Number(process.argv[2] || process.env.PORT || 8000);

// Only what the page needs is public. Everything else (.git, package files, notes) is a 404.
const isPublic = (path) =>
  path === '/index.html' ||
  (/^\/(src|site|node_modules\/three\/(build|examples\/jsm))\//.test(path) && !path.split('/').some((part) => part.startsWith('.')));

const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
};

http
  .createServer(async (req, res) => {
    try {
      let path = posix.normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname).replaceAll('\\', '/'));
      if (path.endsWith('/')) path += 'index.html';
      if (!isPublic(path)) throw new Error('not public');
      const file = join(root, path);
      if (!(await stat(file)).isFile()) throw new Error('not a file');
      res.writeHead(200, {
        'Content-Type': types[extname(file)] || 'application/octet-stream',
        'Cache-Control': 'no-cache',
        'X-Content-Type-Options': 'nosniff',
      });
      res.end(await readFile(file));
    } catch {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('Not found');
    }
  })
  .listen(port, () => console.log(`Smart Walkthrough → http://localhost:${port}`));
