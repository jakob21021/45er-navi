// Kleiner Server nur zum Testen am PC: node server.mjs -> http://localhost:8045
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
const wurzel = path.resolve('docs');
const typen = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.brf': 'text/plain', '.txt': 'text/plain' };
http.createServer((req, res) => {
  const weg = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const datei = path.join(wurzel, weg === '/' ? 'index.html' : weg);
  if (!datei.startsWith(wurzel + path.sep) || !fs.existsSync(datei) || !fs.statSync(datei).isFile()) { res.writeHead(404); return res.end('Nicht gefunden'); }
  res.writeHead(200, { 'Content-Type': (typen[path.extname(datei)] || 'application/octet-stream') + '; charset=utf-8', 'Cache-Control': 'no-store' });
  fs.createReadStream(datei).pipe(res);
}).listen(8045, '127.0.0.1', () => console.log('Navi läuft auf http://localhost:8045'));
