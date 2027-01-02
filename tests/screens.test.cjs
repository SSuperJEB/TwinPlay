const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');

test('view options by source: both can be cropped, only a live view can stop sharing', async () => {
  const module = new vm.SourceTextModule(readFileSync(join(__dirname, '../src/ui/screens.js'), 'utf8'));
  await module.link(() => { throw new Error('screens.js should not import anything'); });
  await module.evaluate();
  const options = (video) => ({ ...module.namespace.viewOptions(video) });

  assert.deepEqual(options({ player: {}, stream: null }), { crop: true, stop: false });
  assert.deepEqual(options({ player: null, stream: {} }), { crop: true, stop: true });
  assert.deepEqual(options({ player: null, stream: null }), { crop: false, stop: false });
});
