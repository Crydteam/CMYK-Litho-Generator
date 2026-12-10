// Small local web server (optional):  node tools/serve.js  ->  http://localhost:8137
//
// Besides the files it keeps the color card calibrations in data/calibration.json, so they survive
// clearing the browser data and are the same in every browser on this computer:
//   GET  /api/calibration   -> { version: 1, file: true|false, filaments: { "<role>|<#hex>|<td>": [r, g, b], ... } }
//                              file: whether data/calibration.json exists. A page never takes "no file" as
//                              "everything was removed": it keeps its own entries and sends them up.
//   POST /api/calibration   <- { set: { key: [r, g, b], ... }, remove: [key, ...] }: a change, merged into
//                              the file, so that two tabs or browsers do not overwrite each other.
//                              Answers with the whole library as it is afterwards.
// It listens on 127.0.0.1 only and answers only when it is addressed as localhost, 127.0.0.1 or [::1] (a page
// of another name that resolves to this computer gets 403). A POST is accepted only from the page it serves
// itself. Folders and files whose name starts with a dot (.git, .claude, ...) are not served.
'use strict';
const http = require('http'), fs = require('fs'), path = require('path');
require(path.join('..', 'js', 'calib.js')); // CL.cardLibClean: the same filter the page uses
const CL = globalThis.CL;
const root = path.resolve(__dirname, '..'), port = Number(process.env.PORT) || 8137;
const calFile = process.env.LITHOCHROMA_CAL || path.join(root, 'data', 'calibration.json');
const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.md': 'text/plain; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif', '.ico': 'image/x-icon',
};
/** The names this server answers to. Any other Host header is a page of another name pointing here (DNS rebinding). */
const HOST = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i;
const hostOk = function (req) { return HOST.test(req.headers.host || ''); };
/** A path with a segment that starts with a dot: .git, .claude, .github, and ".." as well. */
const dotted = function (p) { return p.split(/[\\/]/).some(function (seg) { return seg.charAt(0) === '.'; }); };

/** The library in the file. No file = empty; a file that cannot be read or parsed throws, so it is never overwritten by mistake. */
function readCal() {
  let s;
  try { s = fs.readFileSync(calFile, 'utf8'); } catch (e) { if (e.code === 'ENOENT') return {}; throw e; }
  const d = JSON.parse(s.replace(/^\uFEFF/, ''));
  return CL.cardLibClean(d && d.filaments);
}
function writeCal(lib) {
  const tmp = calFile + '.tmp';
  fs.mkdirSync(path.dirname(calFile), { recursive: true });
  fs.writeFileSync(tmp, JSON.stringify({ version: 1, filaments: lib }, null, 2) + '\n');
  try {
    try { fs.renameSync(tmp, calFile); }
    catch (e) { fs.copyFileSync(tmp, calFile); fs.unlinkSync(tmp); } // Windows: the target may be open in a scanner or sync client
  } catch (e) { try { fs.unlinkSync(tmp); } catch (e2) { /* nothing to clean up */ } throw e; }
}
function json(res, code, obj) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  res.end(JSON.stringify(obj));
}
function api(req, res) {
  if (req.method === 'GET') {
    try { const lib = readCal(); return json(res, 200, { version: 1, file: fs.existsSync(calFile), filaments: lib }); } catch (e) { return json(res, 500, { error: 'read' }); }
  }
  if (req.method !== 'POST') return json(res, 405, { error: 'method' });
  // only the page this server serves may write: a browser sends Origin with every cross-site POST
  const origin = req.headers.origin, host = req.headers.host || '';
  if (origin && origin !== 'http://' + host) return json(res, 403, { error: 'origin' });
  if (!/^application\/json/.test(req.headers['content-type'] || '')) return json(res, 415, { error: 'type' });
  let body = '', over = false;
  req.on('data', function (c) { body += c; if (body.length > 200000) { over = true; req.destroy(); } });
  req.on('end', function () {
    if (over) return;
    let change;
    try { change = JSON.parse(body); } catch (e) { return json(res, 400, { error: 'json' }); }
    if (!change || typeof change !== 'object') return json(res, 400, { error: 'json' });
    let lib;
    try { lib = readCal(); } catch (e) { return json(res, 409, { error: 'unreadable' }); } // leave a broken file to the user
    const set = CL.cardLibClean(change.set);
    Object.keys(set).forEach(function (k) { lib[k] = set[k]; });
    (Array.isArray(change.remove) ? change.remove : []).forEach(function (k) { if (typeof k === 'string' && Object.prototype.hasOwnProperty.call(lib, k)) delete lib[k]; });
    if (Object.keys(lib).length > 2000) return json(res, 413, { error: 'full' });
    try { writeCal(lib); } catch (e) { return json(res, 500, { error: 'write' }); }
    json(res, 200, { version: 1, file: true, filaments: lib });
  });
}

http.createServer(function (req, res) {
  if (!hostOk(req)) { res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Forbidden'); }
  let p;
  try { p = decodeURIComponent(req.url.split('?')[0]); } catch (e) { res.writeHead(400); return res.end(); }
  if (p.indexOf('\0') >= 0) { res.writeHead(400); return res.end(); }
  if (p === '/api/calibration') return api(req, res);
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405, { Allow: 'GET, HEAD' }); return res.end(); }
  if (dotted(p)) { res.writeHead(403); return res.end(); }
  if (p === '/') p = '/index.html';
  const file = path.join(root, p);
  if (!file.startsWith(root + path.sep)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, function (err, data) {
    if (err) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': types[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
    res.end(req.method === 'HEAD' ? undefined : data);
  });
}).listen(port, '127.0.0.1', function () { console.log('LithoChroma is running at http://localhost:' + port); });
