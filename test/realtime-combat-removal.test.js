const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');

function read(relativePath) {
  return fs.readFileSync(path.join(root, relativePath), 'utf8');
}

function exists(relativePath) {
  return fs.existsSync(path.join(root, relativePath));
}

test('canonical root entrypoint routes to the 3D voxel RPG instead of legacy realtime combat app', () => {
  const html = read('index.html');

  assert.match(html, /src\/voxel-rpg\/main\.js/);
  assert.equal(exists('expedition.html'), true);
  assert.equal(html.includes('combat-screen'), false);
  assert.equal(html.includes('id="arena"'), false);
  assert.equal(html.includes('src/app.js'), false);
  assert.equal(html.includes('combat-manuscript.css'), false);
  assert.equal(html.includes('combat-oblique.css'), false);
  assert.equal(html.includes('combat-render-space.css'), false);
});

test('legacy realtime combat runtime and presentation stay removed', () => {
  const removed = [
    'src/app.js',
    'src/app-runtime-state.js',
    'src/desktop-input.js',
    'src/combat-action-profiles.js',
    'src/combat-depth-order-v1.js',
    'src/combat-feel-tuning.js',
    'src/combat-ink-feel-v3.js',
    'src/combat-manuscript-render.js',
    'src/combat-render-space.js',
    'src/combat-shadow-contact.js',
    'combat-manuscript.css',
    'combat-oblique.css',
    'combat-render-space.css',
    'assets/combat/minimal-v0.1'
  ];

  for (const relativePath of removed) {
    assert.equal(exists(relativePath), false, `${relativePath} must remain removed`);
  }
});
