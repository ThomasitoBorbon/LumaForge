const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { spawnSync } = require('node:child_process');
const browser = process.env.LUMAFORGE_BROWSER || (process.platform === 'win32' && [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
].find((file) => fs.existsSync(file)));

test('browser integration: mapping, shows, performance, MIDI, keyframes, effects and media', { skip: !browser }, () => {
  const root = path.resolve(__dirname, '..');
  const local = path.join(root, '.local');
  fs.mkdirSync(local, { recursive: true });
  const html = fs.readFileSync(path.join(root, 'LumaForge.html'), 'utf8')
    .replace('<head>', '<head><base href="../">')
    .replace('<script defer src="js/main.js"></script>', '<script defer src="tests/fixtures/browser-checks.js"></script><script defer src="js/main.js"></script>');
  const entry = path.join(local, 'browser-check.html');
  fs.writeFileSync(entry, html);
  // Node ignores node_modules during test discovery, including managed browser extensions.
  const profile = path.join(local, 'node_modules', 'browser-profile-' + Date.now());
  const run = spawnSync(browser, [
    '--headless', '--disable-gpu', '--disable-extensions', '--no-first-run', '--no-default-browser-check',
    '--allow-file-access-from-files', '--window-size=1440,1000',
    '--screenshot=' + path.join(local, 'browser-check.png'),
    '--user-data-dir=' + profile,
    '--dump-dom', '--virtual-time-budget=10000', pathToFileURL(entry).href,
  ], { encoding: 'utf8', timeout: 30000, maxBuffer: 4 * 1024 * 1024 });
  // Only this invocation's newly created profile is eligible for cleanup.
  assert.equal(path.dirname(profile), path.join(local, 'node_modules'));
  try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 3 }); } catch { /* A browser helper may still hold a file. */ }
  fs.writeFileSync(path.join(local, 'browser-result.html'), run.stdout || '');
  assert.equal(run.status, 0, run.error?.message || run.stderr);
  const result = run.stdout.match(/<pre id="browser-results">([\s\S]*?)<\/pre>/)?.[1];
  assert.ok(result, 'Browser checks did not finish; inspect .local/browser-result.html. ' + run.stderr);
  assert.match(result, /^PASS /, result);
});
