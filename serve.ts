import { createReadStream, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const gameDir = resolve(join(dirname(fileURLToPath(import.meta.url)), 'game'));

function parsePort(argv: string[]): number {
  const flagIdx = argv.indexOf('--port');
  if (flagIdx !== -1 && argv[flagIdx + 1]) {
    const parsed = Number(argv[flagIdx + 1]);
    if (Number.isInteger(parsed) && parsed > 0 && parsed < 65536) {
      return parsed;
    }
  }
  const envPort = Number(process.env.PORT);
  if (Number.isInteger(envPort) && envPort > 0 && envPort < 65536) {
    return envPort;
  }
  return 8080;
}

const CONTENT_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.wasm': 'application/wasm',
};

const port = parsePort(process.argv.slice(2));

const server = createServer((req, res) => {
  const parsedUrl = new URL(req.url ?? '/', `http://127.0.0.1:${port}`);
  let reqPath: string;
  try {
    reqPath = decodeURIComponent(parsedUrl.pathname);
  } catch {
    res.writeHead(400, { 'content-type': 'text/plain; charset=utf-8' }).end('Bad Request');
    return;
  }

  if (reqPath.endsWith('/')) {
    reqPath += 'index.html';
  }

  const safePath = resolve(join(gameDir, normalize(reqPath)));
  if (safePath !== gameDir && !safePath.startsWith(gameDir + sep)) {
    res.writeHead(403, { 'content-type': 'text/plain; charset=utf-8' }).end('Forbidden');
    return;
  }

  let fileSize = 0;
  try {
    const info = statSync(safePath);
    if (!info.isFile()) {
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('Not Found');
      return;
    }
    fileSize = info.size;
  } catch {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('Not Found');
    return;
  }

  const mime = CONTENT_TYPES[extname(safePath).toLowerCase()] ?? 'application/octet-stream';
  res.writeHead(200, {
    'content-type': mime,
    'content-length': fileSize,
    'cache-control': 'no-store',
  });
  createReadStream(safePath).pipe(res);
});

server.listen(port, '127.0.0.1', () => {
  console.log(`Serving game/ at http://127.0.0.1:${port}`);
});
