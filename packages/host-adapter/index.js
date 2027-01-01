'use strict';
/* Host environment adapter: the only package permitted to perform I/O.
 * Allowed Node builtins: fs, http, os, path. Loopback only; no outbound
 * network, no child processes, no package installation, no private-key reads.
 * Engineering evidence only: unlocksNoGate=true, not a certification or permit.
 */

const ALLOWED_BUILTINS = Object.freeze(['fs', 'http', 'os', 'path']);
const LOOPBACK_HOST = '127.0.0.1';
const DEFAULT_PORT = 8770;
const MAX_JSON_BYTES = 1048576;

function assertLoopback(host) {
  const value = host === undefined || host === null ? LOOPBACK_HOST : String(host);
  if (value !== '127.0.0.1' && value !== '::1' && value.toLowerCase() !== 'localhost') {
    throw new Error('loopback-only host required; rejected: ' + value);
  }
  return value;
}

function loadBuiltin(loader, name) {
  if (ALLOWED_BUILTINS.indexOf(name) < 0) {
    throw new Error('builtin not allowed in host adapter: ' + name);
  }
  return loader(name);
}

function readJson(fs, filePath, maxBytes) {
  const limit = maxBytes === undefined ? MAX_JSON_BYTES : maxBytes;
  const stat = fs.statSync(filePath);
  if (!stat.isFile() || stat.size > limit) throw new Error('invalid or oversized JSON file');
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function writeJsonAtomic(fs, path, engine, filePath, obj) {
  const text = engine.canonicalJson(obj) + '\n';
  const tmp = filePath + '.tmp.' + process.pid;
  const fd = fs.openSync(tmp, 'wx', 0o600);
  try {
    fs.writeSync(fd, text, 0, 'utf8');
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  fs.renameSync(tmp, filePath);
  try {
    const dirFd = fs.openSync(path.dirname(filePath), 'r');
    try { fs.fsyncSync(dirFd); } finally { fs.closeSync(dirFd); }
  } catch (err) {
    if (err.code !== 'EINVAL' && err.code !== 'ENOTSUP' && err.code !== 'EISDIR') throw err;
  }
}

function createHost(options) {
  const opts = options || {};
  const loader = opts.requireBuiltin || require;
  const fs = opts.fs || loadBuiltin(loader, 'fs');
  const http = opts.http || loadBuiltin(loader, 'http');
  const path = opts.path || loadBuiltin(loader, 'path');
  const engine = opts.engine || require('@redpacket-bangbang/engine');
  const cli = opts.cli || require('@redpacket-bangbang/cli');
  const host = assertLoopback(opts.host);
  const port = opts.port === undefined ? DEFAULT_PORT : Number(opts.port);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('invalid port');
  const stdout = opts.stdout || ((text) => process.stdout.write(text));
  const stderr = opts.stderr || ((text) => process.stderr.write(text));
  const version = opts.version || readJson(fs, path.join(__dirname, 'package.json')).version;

  function readRows(filePath) {
    const doc = readJson(fs, filePath);
    const rows = Array.isArray(doc) ? doc : doc.rows;
    return engine.rankByMarketCap(rows, doc.limit);
  }

  function handleRequest(req, res) {
    const route = String(req.url || '/').split('?')[0];
    if (req.method !== 'GET' && req.method !== 'POST') {
      res.writeHead(405, {'Content-Type': 'application/json'});
      res.end(engine.canonicalJson({error: 'method_not_allowed'}));
      return;
    }
    let payload;
    if (route === '/api/bangbang/status' || route === '/api/bangbang/rollout-readiness') {
      payload = engine.honestStatus();
    } else if (route === '/api/bangbang/boards') {
      payload = engine.boardSpec('用户选择行业');
    } else {
      res.writeHead(404, {'Content-Type': 'application/json'});
      res.end(engine.canonicalJson({error: 'not_found'}));
      return;
    }
    res.writeHead(200, {'Content-Type': 'application/json',
      'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff'});
    res.end(engine.canonicalJson(payload));
  }

  function startLoopbackServer() {
    const server = http.createServer(handleRequest);
    server.listen({host: host, port: port, exclusive: true});
    return server;
  }

  function run(argv, input) {
    return cli.runCli({argv: argv, engine: engine, input: input, version: version,
      stdout: stdout, stderr: stderr});
  }

  return Object.freeze({
    host: host, port: port, loopbackOnly: true, engine: engine, cli: cli,
    assertLoopback: assertLoopback, readJson: (p) => readJson(fs, p),
    writeJsonAtomic: (p, obj) => writeJsonAtomic(fs, path, engine, p, obj),
    readRows: readRows, handleRequest: handleRequest,
    startLoopbackServer: startLoopbackServer, run: run,
    honestBoundary: engine.honestStatus()
  });
}

module.exports = Object.freeze({
  ALLOWED_BUILTINS: ALLOWED_BUILTINS,
  LOOPBACK_HOST: LOOPBACK_HOST,
  DEFAULT_PORT: DEFAULT_PORT,
  MAX_JSON_BYTES: MAX_JSON_BYTES,
  assertLoopback: assertLoopback,
  createHost: createHost
});
