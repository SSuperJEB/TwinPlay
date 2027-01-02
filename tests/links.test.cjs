const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');

test('a typed link plays in TwinPlay only when it is a direct video link', async () => {
  const module = new vm.SourceTextModule(readFileSync(join(__dirname, '../src/sync/players.js'), 'utf8'),
    { context: vm.createContext({ URL }) });
  await module.link(() => { throw new Error('players.js should not import anything'); });
  await module.evaluate();
  const { directVideoLink } = module.namespace;

  assert.equal(directVideoLink(' example.com/a.mp4 '), 'https://example.com/a.mp4');
  assert.equal(directVideoLink('https://example.com/a.WEBM?x=1'), 'https://example.com/a.WEBM?x=1');
  for (const other of ['', '   ', 'https://www.youtube.com/watch?v=x', 'not a link']) {
    assert.equal(directVideoLink(other), null);
  }
});
