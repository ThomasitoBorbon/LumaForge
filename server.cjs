'use strict';
// The optional preview server holds only transient controller sessions in memory.
const http = require('node:http');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { randomBytes, randomInt } = require('node:crypto');

function createRelay(clock = Date.now) {
  const rooms = new Map(), attempts = new Map();
  const token = () => randomBytes(24).toString('hex');
  const validLevel = (value) => Number.isInteger(value) && value >= 0 && value <= 100;
  function sweep() {
    const now = clock();
    for (const [code, room] of rooms)
      if (now > room.expires || now - room.last > 15000 || (!room.pad && now > room.pairUntil))
        rooms.delete(code);
    for (const [client, entry] of attempts) if (now >= entry.reset) attempts.delete(client);
  }
  function request(data, client) {
    sweep();
    const now = clock();
    if (!data || typeof data !== 'object') return;
    const { op, code, auth, state, action, value } = data;
    if (op === 'create') {
      if (rooms.size >= 32) return;
      let id;
      do { id = String(randomInt(10000000, 100000000)); } while (rooms.has(id));
      const host = token();
      rooms.set(id, { host, queue: [], last: now, pairUntil: now + 180000, expires: now + 43200000 });
      return { code: id, auth: host };
    }
    const room = rooms.get(code);
    if (op === 'pair') {
      if (attempts.size >= 1024) return;
      const rate = attempts.get(client) || { count: 0, reset: now + 60000 };
      attempts.set(client, rate);
      if (++rate.count > 10 || !room || room.pad || now > room.pairUntil) return;
      room.pad = token();
      return { auth: room.pad };
    }
    if (!room || typeof auth !== 'string') return;
    if (auth === room.host) {
      if (op === 'end') {
        rooms.delete(code);
        return { closed: true };
      }
      if (op !== 'sync' || !Array.isArray(state?.names) || !state.names.length || state.names.length > 24 ||
          !state.names.every((n) => typeof n === 'string' && n.length <= 80) ||
          !Number.isInteger(state.current) || !state.names[state.current] || !validLevel(state.level)) return;
      room.last = now;
      room.state = {
        names: state.names, current: state.current, level: state.level,
        playing: state.playing === true, black: state.black === true, ready: state.ready === true,
      };
      const commands = room.queue.splice(0).filter((cmd) => now - cmd.at < 2000);
      return { paired: !!room.pad, commands: state.ready ? commands : [] };
    }
    if (auth !== room.pad) return;
    if (op === 'status') return { state: room.state || null };
    if (op === 'send' && room.state?.ready && room.queue.length < 24 && now - room.last < 3000) {
      const direct = ['play', 'black', 'runShow', 'previous', 'next', 'panic'];
      if (action === 'master' ? !validLevel(value) :
          !direct.includes(action) && !room.state.names.some((_, i) => action === 'scene-' + i)) return;
      room.queue.push({ action, value: action === 'master' ? value : null, at: now });
      return { accepted: true };
    }
  }
  return { request, sweep };
}

function createServer() {
  const relay = createRelay();
  const cleanup = setInterval(relay.sweep, 5000);
  cleanup.unref();
  const server = http.createServer(async (req, res) => {
    function respond(status, body, type = 'application/json') {
      res.writeHead(status, {
        'Content-Type': type + '; charset=utf-8', 'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin',
        'X-Frame-Options': 'DENY',
      });
      res.end(body);
    }
    const file = req.url.split('?')[0];
    if (req.method === 'GET' && (file === '/' || file === '/index.html' || file === '/LumaForge.html' ||
        /^\/(js\/[a-z0-9-]+\.js|css\/[a-z0-9-]+\.css)$/.test(file))) {
      const type = file.endsWith('.js') ? 'text/javascript' : file.endsWith('.css') ? 'text/css' : 'text/html';
      try {
        return respond(200, readFileSync(join(__dirname, type === 'text/html' ? 'LumaForge.html' : file)), type);
      } catch { return respond(404, '{}'); }
    }
    if (req.method !== 'POST' || req.url !== '/control') return respond(404, '{}');
    const origin = req.headers.origin;
    if (!['http://' + req.headers.host, 'https://' + req.headers.host].includes(origin) ||
        req.headers['content-type'] !== 'application/json' || req.headers['sec-fetch-site'] === 'cross-site')
      return respond(403, '{}');
    try {
      const chunks = [];
      let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 16384) return respond(413, '{}');
        chunks.push(chunk);
      }
      const result = relay.request(JSON.parse(Buffer.concat(chunks).toString()), req.socket.remoteAddress);
      return result ? respond(200, JSON.stringify(result)) : respond(403, '{}');
    } catch { respond(400, '{}'); }
  });
  server.on('close', () => clearInterval(cleanup));
  return server;
}
if (require.main === module) {
  const port = Number(process.env.LUMAFORGE_PORT || 8787);
  const bind = process.env.LUMAFORGE_BIND_IP || '127.0.0.1';
  createServer().listen(port, bind, () => console.log('LumaForge listening at http://' + bind + ':' + port));
}
module.exports = { createRelay, createServer };
