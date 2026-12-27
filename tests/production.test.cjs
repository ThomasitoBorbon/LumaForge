const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const context = vm.createContext({});
function load(...names) {
  for (const name of names)
    vm.runInContext(fs.readFileSync(path.join(__dirname, '../js/' + name + '.js'), 'utf8'), context);
}
load('geometry', 'mapping', 'project', 'performance');
const app = vm.runInContext('LumaForge', context);

test('MIDI distinguishes channels, CC, note releases and unsupported messages', () => {
  const read = app.midiMessage;
  assert.equal(read([144, 35, 127]).key, read([128, 35, 64]).key);
  assert.equal(read([128, 35, 64]).value, 0);
  assert.notEqual(read([144, 35, 127]).key, read([145, 35, 127]).key);
  assert.equal(read([176, 35, 75]).cc, true);
  assert.equal(read([240, 35, 75]), undefined);
  assert.equal(read([176, 1]), undefined);
});
