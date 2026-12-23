// SPDX-License-Identifier: GPL-3.0-or-later
// A test tool, not part of the app. The app runs by opening index.html from a
// folder and never needs a server. The browser tests must also prove that the
// same folder works unchanged at a web address, so this serves the repository
// folder as static files on this computer only, for the length of a test run.
//
// /__folder/<mark> answers 200 only for this server's own folder
// (tests/helpers/test-port.js), so the tests never take a server left
// running for another working copy for their own.
//
//   node tests/helpers/static-server.js [port]
'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { portFor, folderMark } = require('./test-port.js');

const ROOT = path.resolve(__dirname, '..', '..');
const PORT = Number(process.argv[2]) || portFor(ROOT);
const MARK = '/__folder/' + folderMark(ROOT);
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png', '.woff2': 'font/woff2', '.wav': 'audio/wav', '.txt': 'text/plain; charset=utf-8',
};

http.createServer((req, res) => {
  const fail = (code) => { res.writeHead(code, { 'Content-Type': 'text/plain' }); res.end(String(code)); };
  if (req.method !== 'GET' && req.method !== 'HEAD') return fail(405);
  let rel;
  try { rel = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { return fail(400); }
  if (rel.startsWith('/__folder/')) return fail(rel === MARK ? 200 : 404);
  if (rel.endsWith('/')) rel += 'index.html';
  const file = path.join(ROOT, rel);
  if (file !== ROOT && !file.startsWith(ROOT + path.sep)) return fail(403);
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) return fail(404);
    res.writeHead(200, {
      'Content-Type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream',
      'Content-Length': st.size,
      'Cache-Control': 'no-store',
    });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(file).pipe(res);
  });
}).listen(PORT, '127.0.0.1', () => {
  console.log(`Serving ${ROOT} at http://127.0.0.1:${PORT}/ for the browser tests`);
});
