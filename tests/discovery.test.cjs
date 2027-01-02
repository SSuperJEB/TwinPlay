const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');

test('discovery counts each tab or external player once without dropping choices', async () => {
  const module = new vm.SourceTextModule(readFileSync(join(__dirname, '../src/sync/sources.js'), 'utf8'));
  await module.link(() => new vm.SyntheticModule(
    ['scanVideos', 'driveVideo', 'installFrameRelay', 'locateInTab'],
    function () {}, { context: module.context },
  ));
  await module.evaluate();
  const { countFoundVideos } = module.namespace;
  const sources = [
    { kind: 'tab', tabId: 1, id: 'a' },
    { kind: 'tab', tabId: 1, id: 'b' },
    { kind: 'tab', tabId: 2, id: 'c' },
    { kind: 'tab', tabId: 2, id: 'd' },
  ];
  assert.equal(countFoundVideos(sources), 2);
  assert.equal(sources.length, 4);
  assert.equal(countFoundVideos([]), 0);
  assert.equal(countFoundVideos([...sources, { kind: 'vlc', id: 'vlc' }, { kind: 'vlc', id: 'vlc' }]), 3);
});

test('both empty cards show a disabled sharing button with instructions', () => {
  const panel = readFileSync(join(__dirname, '../src/ui/panel.js'), 'utf8');
  const describeView = panel.slice(panel.indexOf('function describeView('), panel.indexOf('\nfunction draw()'));
  const drawCard = panel.slice(panel.indexOf('function drawCard('), panel.indexOf('\n// ---------- Finding videos'));
  const cards = new Map();
  const context = vm.createContext({
    cards,
    document: { activeElement: null },
    healthOf: () => ['idle', 'Empty'],
    sharing: new Set(),
  });
  vm.runInContext(`${describeView}\n${drawCard}`, context);
  for (let i = 0; i < 2; i++) {
    const video = { source: null, status: null };
    const parts = new Map();
    const card = {
      toggleAttribute() {},
      querySelector(selector) {
        if (!parts.has(selector)) parts.set(selector, { dataset: {}, setAttribute() {} });
        return parts.get(selector);
      },
      querySelectorAll: () => [],
    };
    cards.set(video, card);
    context.drawCard(video, i);
    assert.equal(parts.get('.share').hidden, false);
    assert.equal(parts.get('.share').disabled, true);
    assert.equal(parts.get('.share').textContent, 'Show here + sound wave');
    assert.match(parts.get('.see-help').textContent, /choose a video first/i);
  }
});

test('discovery reports the unique tab count, not the number of elements', async () => {
  const panel = readFileSync(join(__dirname, '../src/ui/panel.js'), 'utf8');
  const findVideos = panel.slice(panel.indexOf('async function findVideos()'), panel.indexOf('\n// ---------- Saved watches'));
  const helperText = {};
  const session = { videos: [], locked: false, message: '' };
  const context = vm.createContext({
    session,
    settings: { helper: false },
    say() {},
    findTabVideos: async () => [1, 1, 2, 2].map((tabId) => ({ kind: 'tab', tabId })),
    findOtherVideos: async () => ({ videos: [], helperRunning: false }),
    countFoundVideos: (sources) => new Set(sources.map((source) => source.tabId)).size,
    fillChoices() {},
    element: () => helperText,
  });
  vm.runInContext(`let available = []; ${findVideos}`, context);
  await context.findVideos();
  assert.equal(session.message, 'Found 2 videos. Choose one in each card.');
});
