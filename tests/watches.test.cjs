const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');

test('bookmarks survive watch updates and are removed with their watch', async () => {
  let saved = {};
  const chrome = { storage: { local: {
    get: async () => structuredClone(saved),
    set: async (value) => { saved = structuredClone(value); },
  } } };
  const context = vm.createContext({ chrome });
  const code = fs.readFileSync(path.join(__dirname, '..', 'src', 'sync', 'watches.js'), 'utf8');
  const module = new vm.SourceTextModule(code, { context });
  await module.link(() => {});
  await module.evaluate();
  const watches = module.namespace;
  const videos = [{ key: 'first', offset: 0 }, { key: 'second', offset: 4 }];
  await watches.rememberWatch(videos, 1, 'Pair');
  await watches.addBookmark('first | second', { id: 'one', name: 'Moment', position: 15 });
  await watches.savePreset('first | second', [0, 4]);
  videos[1].offset = 9;
  await watches.rememberWatch(videos, 20, 'Pair');
  assert.equal((await watches.listWatches())[0].bookmarks[0].position, 15);
  assert.equal((await watches.listWatches())[0].preset.offsets[1], 4);
  for (let i = 0; i < 10; i++) await watches.rememberWatch([{ key: `other-${i}` }], 0, 'Other');
  assert.equal((await watches.listWatches()).length, 9);
  assert.ok((await watches.listWatches()).some((watch) => watch.id === 'first | second'));
  await watches.deleteBookmark('first | second', 'one');
  assert.equal((await watches.listWatches())[0].bookmarks.length, 0);
  await watches.addBookmark('first | second', { id: 'two', name: 'Other', position: 30 });
  await watches.deleteWatch('first | second');
  assert.ok(!(await watches.listWatches()).some((watch) => watch.id === 'first | second'));
});
