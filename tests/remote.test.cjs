const test = require('node:test');
const assert = require('node:assert/strict');
const { createRelay } = require('../server.cjs');

const state = { names: ['One', 'Two'], current: 0, level: 82, ready: true };

test('a single paired controller can see only live state and queue allowed actions once', () => {
  const { request } = createRelay();
  const host = request({ op: 'create' }), code = host.code;
  const pad = { code, ...request({ op: 'pair', code }) };
  assert.ok(pad.auth && pad.auth !== host.auth);
  assert.equal(request({ op: 'pair', code }), undefined);
  assert.equal(request({ op: 'status', code }), undefined);
  assert.equal(request({ op: 'end', ...pad }), undefined);
  request({ op: 'sync', ...host, state: { ...state, media: 'private' } });
  const status = request({ op: 'status', ...pad }).state;
  assert.equal(status.media, undefined);
  assert.deepEqual(status.names, state.names);
  const send = (action, value) => request({ op: 'send', ...pad, action, value });
  assert.equal(send('scene-2'), undefined);
  assert.equal(send('master', 101), undefined);
  assert.equal(send('delete'), undefined);
  assert.ok(send('scene-1').accepted);
  assert.ok(send('master', 50).accepted);
  const sync = () => request({ op: 'sync', ...host, state });
  assert.deepEqual(sync().commands.map((cmd) => cmd.action), ['scene-1', 'master']);
  assert.equal(sync().commands.length, 0);
  request({ op: 'end', ...host });
  assert.equal(send('black'), undefined);
});

test('stale, blocked and disconnected controllers cannot replay commands', () => {
  let now = 0;
  const { request } = createRelay(() => now);
  const host = request({ op: 'create' });
  const pad = { code: host.code, ...request({ op: 'pair', code: host.code }) };
  const sync = (ready) => request({ op: 'sync', ...host, state: { ...state, ready } });
  const send = () => request({ op: 'send', ...pad, action: 'next' });
  sync(false);
  assert.equal(send(), undefined);
  sync(true);
  send();
  now += 2100;
  assert.equal(sync(true).commands.length, 0);
  now += 16000;
  assert.equal(sync(true), undefined);
  assert.equal(send(), undefined);
});

test('pairing expires and repeated invalid attempts are rate limited', () => {
  let now = 0;
  const { request } = createRelay(() => now);
  const host = request({ op: 'create' });
  for (let i = 0; i < 10; i++) request({ op: 'pair', code: 'invalid' }, 'phone');
  assert.equal(request({ op: 'pair', code: host.code }, 'phone'), undefined);
  for (let i = 1; i <= 18; i++) {
    now += 10000;
    assert.ok(request({ op: 'sync', ...host, state }));
  }
  now++;
  assert.equal(request({ op: 'pair', code: host.code }, 'phone'), undefined);
});
