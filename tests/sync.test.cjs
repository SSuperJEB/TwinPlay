const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');

async function setup() {
  const states = new Map();
  const commands = [];
  const context = vm.createContext({ Date, Promise, Math });
  const sources = new vm.SyntheticModule(['readOrControl', 'TIMING', 'findTabVideos'], function () {
    this.setExport('TIMING', { here: { reactionTime: 0, seekIfOffBy: 0.8, adjustSpeedIfOffBy: 0.1 } });
    this.setExport('findTabVideos', async () => []);
    this.setExport('readOrControl', async (source, command) => {
      commands.push({ id: source.id, ...command });
      const state = states.get(source.id);
      if (!state) return null;
      if (command.pause) state.paused = true;
      if (command.play) state.paused = false;
      if (command.seek !== undefined) state.time = command.seek;
      if (command.speed !== undefined) state.speed = command.speed;
      return { ...state };
    });
  }, { context });
  const code = fs.readFileSync(path.join(__dirname, '..', 'src', 'sync', 'sync.js'), 'utf8');
  const module = new vm.SourceTextModule(code, { context });
  await module.link(() => sources);
  await module.evaluate();
  const sync = module.namespace;
  for (const id of [1, 2]) {
    states.set(id, { time: 10 + id, duration: 300, paused: false, ready: true, seekable: true, speed: 1 });
    const video = sync.createVideo();
    video.source = { kind: 'here', id };
    video.status = { ...states.get(id) };
    video.offset = id - 1;
    video.shouldBePlaying = true;
    sync.session.videos.push(video);
  }
  sync.session.locked = true;
  sync.session.playing = true;
  sync.session.position = 10;
  return { sync, states, commands };
}

test('disconnect holds reachable players, restores offsets and waits for play', async () => {
  const { sync, states } = await setup();
  states.set(2, null);
  await sync.update();
  assert.equal(states.get(1).paused, true);
  assert.equal(sync.session.recovering, true);
  assert.equal(sync.session.playing, false);
  assert.equal(sync.session.position, 11);

  states.get(1).paused = false;
  await sync.update();
  assert.equal(states.get(1).paused, true);

  states.set(2, { time: 40, duration: 300, paused: false, ready: true, seekable: true, speed: 1 });
  await sync.update();
  assert.equal(sync.session.recovering, false);
  assert.equal(states.get(1).time, 11);
  assert.equal(states.get(2).time, 12);
  assert.equal(states.get(1).paused, true);
  assert.equal(states.get(2).paused, true);
  await sync.setPlaying(true);
  assert.equal(states.get(1).paused, false);
  assert.equal(states.get(2).paused, false);
});

test('buffering holds ready videos and resumes after the slow player is ready', async () => {
  const { sync, states } = await setup();
  states.get(2).ready = false;
  await sync.update();
  assert.equal(sync.session.buffering, true);
  assert.equal(states.get(1).paused, true);
  states.get(2).ready = true;
  await sync.update();
  assert.equal(sync.session.buffering, false);
  assert.equal(states.get(1).paused, false);
});

test('pausing one player right after syncing pauses both and keeps position and offset', async () => {
  const { sync, states } = await setup();
  sync.session.ignorePlayerChangesUntil = Date.now() + 10000;
  states.get(1).paused = true;
  await sync.update();
  assert.equal(states.get(1).paused, true);
  sync.session.ignorePlayerChangesUntil = 0;
  await sync.update();
  assert.equal(sync.session.playing, false);
  assert.equal(states.get(1).paused, true);
  assert.equal(states.get(2).paused, true);
  assert.equal(sync.session.position, 11);
  assert.equal(states.get(2).time, 12);
});

test('a player that ignores pause is reported and does not restart the others', async () => {
  const { sync, states } = await setup();
  Object.defineProperty(states.get(2), 'paused', { get: () => false, set() {}, enumerable: true });
  await sync.setPlaying(false);
  sync.session.ignorePlayerChangesUntil = 0;
  await sync.update();
  assert.match(sync.session.message, /didn’t pause/);
  assert.equal(sync.session.playing, false);
  assert.equal(states.get(1).paused, true);
});

test('drift correction seeks a video that falls far behind', async () => {
  const { sync, states, commands } = await setup();
  states.get(2).time = 3;
  await sync.update();
  assert.ok(commands.some((command) => command.id === 2 && command.seek === 12));
  const video = sync.session.videos[1];
  assert.equal(sync.driftStatus(video), 'Correcting');
  sync.session.playing = false;
  video.status.time = 12.5;
  assert.equal(sync.driftStatus(video), 'Slightly off');
  video.status.time = 12;
  assert.equal(sync.driftStatus(video), 'Synced');
});

test('disconnection messages identify the player and a next step', async () => {
  const { sync, states } = await setup();
  sync.session.videos[1].source.kind = 'vlc';
  states.set(2, null);
  await sync.update();
  assert.match(sync.session.message, /VLC.*setup/);
  assert.match(sync.disconnectMessage({ kind: 'tab' }), /Find videos/);
  assert.match(sync.disconnectMessage({ kind: 'here', key: 'local:movie:1' }), /Open file/);
});
