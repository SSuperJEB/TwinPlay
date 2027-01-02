// THE SCREEN: draws the control window and reacts to clicks and keys.
// Syncing lives in sync.js, the timeline in timeline.js,
// tap to sync in tap.js, and saved watches in watches.js.

import * as sync from '../sync/sync.js';
import { session, chosenVideos, isReady } from '../sync/sync.js';
import { settings, findTabVideos, findVideosInTab, findOtherVideos } from '../sync/sources.js';
import { hookKeys } from '../extension/page.js';
import { createTimeline } from './timeline.js';
import { isTapping, tapInstructions, startTapping, tap, cancelTapping } from '../sync/tap.js';
import { listWatches, rememberWatch, renameWatch, deleteWatch, clearWatches, addBookmark, deleteBookmark, savePreset, deletePreset } from '../sync/watches.js';
import { createWaveforms } from '../sync/waveform.js';
import { createPlayer, releasePlayers, isVideoLink } from '../sync/players.js';
import { createScreens } from './screens.js';
import { createShortcuts } from './shortcuts.js';
import { formatTime, parseTime } from '../sync/time.js';

const element = (id) => document.getElementById(id);

const COLORS = ['#ff8a70', '#5cd6f0', '#d9a0ff', '#ffd166'];
const LIGHT_COLORS = ['#a12c1b', '#00647a', '#703898', '#785100'];
let currentTheme = 'dark';
let videoColors = COLORS;
const colorFor = (id) => videoColors[(id - 1) % videoColors.length];

const cards = new Map(); // video -> its card on screen
const sharing = new Set(); // videos waiting on the share dialog
const shareProblems = new Map(); // video -> why its last share didn't work
let available = [];      // everything "Find videos" turned up
let lastTouched = null;  // the card the [ ] keys apply to
let cardCount = 0;
const waveforms = createWaveforms((message) => {
  if (message) session.message = message;
  draw();
});

// Do one thing at a time, so two commands never fight over a video.
let queue = Promise.resolve();
let waiting = 0;
function inOrder(task) {
  waiting++;
  queue = queue
    .then(task)
    .catch((error) => { session.message = `Something went wrong: ${error.message}`; })
    .then(draw)
    .finally(() => waiting--);
}

function say(message) {
  session.message = message;
  draw();
}

const nameOf = (video) => `Video ${session.videos.indexOf(video) + 1}`;

// ---------- Cards ----------

function addCard() {
  const video = sync.createVideo();
  video.id = ++cardCount;
  video.color = colorFor(video.id);
  session.videos.push(video);
  const card = element('cardTemplate').content.firstElementChild.cloneNode(true);
  card.style.setProperty('--video', video.color);
  cards.set(video, card);
  element('cards').append(card);
  const part = (selector) => card.querySelector(selector);

  card.addEventListener('pointerdown', () => { lastTouched = video; });

  part('select').onchange = () => {
    const { value } = part('select');
    if (value !== 'here') inOrder(() => choose(video, available[value] ?? null));
  };

  part('.link').onkeydown = (event) => {
    if (event.key !== 'Enter' || !part('.link').value.trim()) return;
    openLink(video, part('.link').value.trim());
    part('.link').value = '';
    part('.link').blur();
  };

  for (const button of card.querySelectorAll('[data-step]')) {
    const seconds = Number(button.dataset.step);
    button.onclick = () => inOrder(async () => {
      if (!video.status) return;
      // Tiny steps while synced adjust on the fly; big ones pause first.
      if (session.locked && Math.abs(seconds) < 1) await sync.nudge(video, seconds);
      else await sync.stepOne(video, seconds);
      await save();
    });
  }

  part('.open-file').onclick = () => part('.file').click();
  part('.file').onchange = () => {
    const [file] = part('.file').files;
    part('.file').value = '';
    if (file) openFile(video, file);
  };

  part('.play-one').onclick = () => inOrder(() => (session.locked ? sync.togglePlay() : sync.toggleOne(video)));

  part('.jump').onkeydown = (event) => {
    if (event.key !== 'Enter') return;
    const seconds = parseTime(part('.jump').value);
    if (seconds === null) {
      say('Enter a time like 62.51, 1:02.51 or 1:02:03.51.');
      return;
    }
    part('.jump').value = '';
    part('.jump').blur();
    inOrder(async () => { await sync.moveOne(video, seconds); await save(); });
  };

  part('.volume').oninput = () => inOrder(() => sync.send(video, { volume: Number(part('.volume').value) }));
  part('.volume').onchange = () => part('.volume').blur();

  part('.share').onclick = async () => {
    if (sharing.has(video)) return;
    if (waveforms.isCapturing(video)) {
      stopSharing([video]);
      return;
    }
    sharing.add(video);
    shareProblems.delete(video);
    draw();
    try {
      await waveforms.share(video);
      say('Sharing. The sound wave builds on the timeline as the video plays.');
    } catch (error) {
      const problem = error.name === 'NotAllowedError'
        ? 'Tab sharing was cancelled. To try again, pick the video’s tab and leave tab audio on.'
        : `Couldn’t share the tab: ${error.message}`;
      shareProblems.set(video, problem);
      say(problem);
    } finally {
      sharing.delete(video);
      draw();
    }
  };

  part('.remove').onclick = () => inOrder(async () => {
    await stopSync();
    await removeCard(video);
  });

  fillChoices(video);
}

// Syncing needs two slots, so the last two are emptied instead of removed.
async function removeCard(video) {
  if (session.videos.length <= 2) {
    await choose(video, null);
    cards.get(video).querySelector('select').value = '';
    return;
  }
  session.videos = session.videos.filter((other) => other !== video);
  waveforms.clear(video);
  cards.get(video).remove();
  cards.delete(video);
  releasePlayers(session.videos.map((each) => each.source));
}

async function choose(video, source) {
  await stopSync();
  if (video.source !== source) {
    waveforms.clear(video);
    shareProblems.delete(video);
  }
  video.source = source;
  video.status = null;
  if (source?.kind === 'here') source.assigned = true;
  releasePlayers(session.videos.map((each) => each.source));
  await sync.send(video);
}

// Puts a player that lives inside TwinPlay onto a card.
function useHere(video, source) {
  inOrder(async () => {
    if (!cards.has(video)) return;
    await choose(video, source);
    session.videos.forEach(fillChoices);
    session.message = 'Playing inside TwinPlay. Line the videos up: drag a bar, or use “Tap to sync”.';
  });
}

async function openFile(video, file) {
  say(`Opening ${file.name}…`);
  const address = URL.createObjectURL(file);
  try {
    useHere(video, await createPlayer(address,
      { name: file.name, key: `local:${file.name}:${file.size}`, holder: element('loading') }));
  } catch {
    say(`The browser can’t play ${file.name} (unsupported format). Open it in VLC instead.`);
  }
}

// Opens an address in a new tab of the normal browser window.
async function openTab(address) {
  const browserWindow = await chrome.windows.getLastFocused({ windowTypes: ['normal'] });
  return chrome.tabs.create({ url: address, windowId: browserWindow.id });
}

// Some sites only load the video after you press play, so give it a while.
async function waitForVideo(tabId) {
  for (let attempt = 0; attempt < 60; attempt++) {
    const tab = await chrome.tabs.get(tabId).catch(() => null);
    if (!tab) return null; // closed
    const found = await findVideosInTab(tab);
    if (found[0]?.duration) {
      available = [...available.filter((source) => source.tabId !== tabId), ...found];
      return found[0];
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  return null;
}

// Opens a pasted link and puts its video on the card.
async function openLink(video, text) {
  const address = /^[a-z]+:\/\//i.test(text) ? text : `https://${text}`;
  let url;
  try {
    url = new URL(address);
  } catch {
    say('That doesn’t look like a link.');
    return;
  }

  // Direct video files play inside TwinPlay; websites keep using their own tab.
  let fallback = '';
  if (isVideoLink(url.href)) {
    say('Opening…');
    const name = decodeURIComponent(url.pathname.split('/').pop());
    try {
      useHere(video, await createPlayer(url.href, { name, key: url.href, holder: element('loading') }));
      return;
    } catch {
      fallback = 'TwinPlay couldn’t play that link itself, so it opened in a tab. ';
    }
  }

  let tab;
  try {
    tab = await openTab(url.href);
  } catch {
    say('That link couldn’t be opened.');
    return;
  }
  say(`${fallback}Opening… if the video doesn’t start by itself, press play on it.`);
  const found = await waitForVideo(tab.id);
  if (!found) {
    say('No video found on that page. Press play on it, then click “Find videos”.');
    return;
  }
  inOrder(async () => {
    if (!cards.has(video)) return;
    await choose(video, found);
    session.videos.forEach(fillChoices);
    session.message = `${fallback || 'Got it. '}Now line them up: drag a bar, or use “Tap to sync”.`;
  });
}

function fillChoices(video) {
  const select = cards.get(video).querySelector('select');
  const current = available.findIndex((source) =>
    source.kind === video.source?.kind && source.id === video.source.id && source.tabId === video.source.tabId);

  const options = available.map((source, i) =>
    new Option(`${source.label} · ${source.duration ? formatTime(source.duration) : '?'}`, i));
  const here = video.source?.kind === 'here' ? video.source : null;
  if (here) options.unshift(new Option(here.label, 'here'));
  select.replaceChildren(new Option('Or choose an open video…', ''), ...options);
  select.value = here ? 'here' : current >= 0 ? String(current) : '';
  if (!here && current < 0) {
    waveforms.clear(video);
    video.source = video.status = null;
  }
}

// ---------- Drawing ----------

// The health light: is this video where it should be?
function healthOf(video) {
  const { status } = video;
  if (!video.source) return ['idle', 'Empty'];
  if (!status) return ['bad', 'Not responding'];
  if (!session.locked) return ['idle', 'Not locked'];
  if (!status.seekable) return ['warn', 'Can’t check sync'];
  if (session.playing && !status.ready) return ['warn', 'Waiting for video'];
  if (!sync.hasContentNow(video)) {
    return ['idle', session.position + video.offset < 0 ? 'Starts later' : 'Finished'];
  }
  const state = sync.driftStatus(video);
  return [state === 'Synced' ? 'good' : 'warn', state];
}

// Under each timeline lane: what its sound wave should be showing, and what to try
// if it isn't. Only says what TwinPlay can actually tell.
function waveState(video) {
  const { source, status } = video;
  const state = (level, text) => ({ level, text });
  const heard = waveforms.samples(video)?.size > 0;
  const capturing = waveforms.isCapturing(video);
  const name = nameOf(video);

  if (source.kind === 'vlc' || source.kind === 'app') {
    return state('info', 'No sound wave for this kind of video. Line it up with “Tap to sync” or the ± buttons.');
  }
  if (waveforms.failure(video)) {
    return state('warn', `${waveforms.failure(video)} Sync still works: use “Tap to sync” or the ± buttons.`);
  }
  if (waveforms.isSilent(video)) {
    return state('warn', source.kind === 'tab'
      ? 'Nothing heard for a few seconds. A quiet scene is normal; otherwise unmute the tab, or stop sharing and share this video’s own tab with tab audio on.'
      : 'Nothing heard for a few seconds. A quiet scene is normal; otherwise check this video has sound.');
  }
  if (source.kind === 'tab' && !capturing) {
    if (shareProblems.has(video)) return state('warn', shareProblems.get(video));
    if (heard) return state('info', 'Sharing is off. The wave collected so far is kept; share again to add more.');
    if (status.protected) {
      return state('info', 'Protected video. Sync works without a wave; sharing only adds one if the site allows its sound.');
    }
    return state('info', `No wave, and none needed to sync. To draw one (optional), use “Show here + sound wave” on ${name}’s card.`);
  }
  if (status.paused) {
    return heard
      ? state('info', 'Paused. Drag a bar until matching loud moments sit one above the other.')
      : state('info', 'Nothing drawn yet: this video hasn’t played here. Press play and bars appear behind the now line.');
  }
  if (!heard) {
    return state('info', 'Listening. Bars should appear behind the now line in a few seconds; if the video is buffering, wait for it.');
  }
  return state('good', 'Drawing. Only the parts you’ve played have bars.');
}

// Videos that can't have a lane at all still get an explanation.
function timelineNotes() {
  return chosenVideos().flatMap((video) => {
    const { status } = video;
    let text = '';
    if (!status) text = sync.disconnectMessage(video.source);
    else if (!status.seekable) text = 'only allows play and pause, so it has no timeline.';
    else if (!(status.duration < 1e9)) text = 'has no fixed length (a live stream?), so it has no timeline.';
    return text ? [{ color: video.color, text: !status ? `${nameOf(video)}: ${text}` : `${nameOf(video)} ${text}` }] : [];
  });
}

// The words and button under a card that explain where the picture and sound wave are.
function describeView(video) {
  const { source, status } = video;
  if (!source) {
    return { help: 'Open a video file or paste a direct video link to watch it here. Websites open in their own tab.' };
  }
  if (!status) return { help: sync.disconnectMessage(source) };
  if (source.kind === 'vlc') return { help: 'Plays in VLC. TwinPlay controls it but can’t show it or draw its sound wave.' };
  if (source.kind === 'app') return { help: 'Plays in its own app. TwinPlay can’t show it or draw its sound wave.' };
  if (source.kind === 'here') {
    return { help: waveforms.failure(video) || (waveforms.isSilent(video)
      ? 'Playing here, but there’s no sound to draw.'
      : 'Playing here. The sound wave draws on the timeline as you play it.') };
  }

  const protectedVideo = status?.protected;
  let help = protectedVideo
    ? 'Protected video: watch it in its tab. Sharing is optional and only adds the sound wave, if the site allows it.'
    : 'Optional for sync. Share this tab to see website videos side by side here and draw a sound wave. Your browser shows a bar for each shared tab.';
  if (waveforms.isCapturing(video)) {
    help = video.status?.box
      ? 'Sharing is optional. Stopping ends the live view and keeps the sound wave collected so far.'
      : 'Showing the whole shared tab because the video position isn’t available. Stopping keeps the sound wave collected so far.';
  }
  const button = sharing.has(video) ? 'Waiting for you to pick the tab…'
    : waveforms.isCapturing(video) ? 'Stop sharing'
    : protectedVideo ? 'Add sound wave' : 'Show here + sound wave';
  return { help, button };
}

function draw() {
  for (const video of session.videos) {
    if (video.source?.kind === 'tab') video.source.showCrop = waveforms.isCapturing(video);
  }
  session.videos.forEach(waveforms.follow);
  session.videos.forEach(drawCard);
  screens.draw(session.videos.map((video, index) => ({
    id: video.id,
    name: `Video ${index + 1}`,
    color: video.color,
    player: video.source?.kind === 'here' ? video.source.element : null,
    stream: video.status && !video.status.protected ? waveforms.liveStream(video) : null,
    box: video.status?.box,
  })));
  const ready = isReady();
  const synced = session.locked && ready;

  // Playback and sync controls appear once two videos answer, and stay while a locked one reconnects.
  const loaded = chosenVideos().length;
  document.body.toggleAttribute('data-ready', ready || session.locked);
  document.body.toggleAttribute('data-loaded', loaded > 0);
  document.body.toggleAttribute('data-locked', synced);
  const step = synced ? 'Synced. Watch together.'
    : ready ? 'Line them up, then lock sync'
    : loaded > 1 ? 'Waiting for both videos to respond'
    : loaded ? 'Now load the second video' : 'Load two videos to start';
  if (element('stepTitle').textContent !== step) element('stepTitle').textContent = step;

  element('lock').disabled = !ready;
  element('lock').textContent = session.locked ? 'Unlock' : 'Lock sync';
  element('lock').classList.toggle('primary', !session.locked);
  for (const id of ['toggle', 'back', 'forward']) element(id).disabled = !synced;
  element('toggle').classList.toggle('playing', session.playing);
  element('toggle').ariaLabel = session.playing ? 'Pause all' : 'Play all';
  element('tap').disabled = !ready || isTapping();
  element('swap').disabled = chosenVideos().filter((v) => v.status?.volume !== undefined).length < 2;
  element('clock').textContent = formatTime(synced ? session.position : 0, true);
  element('message').textContent = session.message;
  const shared = session.videos.filter((video) => waveforms.liveStream(video)).length;
  element('stopSharing').hidden = shared === 0;
  element('stopSharing').textContent = `Stop sharing${shared > 1 ? ` all ${shared}` : ''} · keeps sound wave`;
  element('tapPanel').hidden = !isTapping();
  if (isTapping()) element('tapText').textContent = tapInstructions(nameOf);

  // The guide ticks off each step as it happens.
  const done = [ready, synced, synced && session.playing];
  [...element('guideSteps').children].forEach((step, i) => { if (done[i]) step.classList.add('done'); });

  // Unlocked, "now" is wherever each video currently is.
  timeline.draw({
    head: session.locked ? session.position : 0,
    videos: sync.videosWithTimeline()
      .filter((video) => video.status.duration < 1e9)
      .map((video) => ({
        id: video.id,
        tag: nameOf(video),
        name: video.source.label,
        color: video.color,
        offset: session.locked ? video.offset : video.status.time,
        actualTime: video.status.time,
        duration: video.status.duration,
        samples: waveforms.samples(video),
        bucketSeconds: waveforms.bucketSeconds,
        state: waveState(video),
      })),
    notes: timelineNotes(),
  });
}

function drawCard(video, index) {
  const card = cards.get(video);
  const part = (selector) => card.querySelector(selector);
  const status = video.status;
  const hasTimeline = Boolean(status?.seekable);

  card.toggleAttribute('data-empty', !video.source);
  part('h2').textContent = `Video ${index + 1}`;
  const [level, text] = healthOf(video);
  part('.health').dataset.level = level;
  part('.health span').textContent = text;
  part('.time').textContent = hasTimeline ? formatTime(status.time, true) : '–:––';
  part('.total').textContent = hasTimeline && status.duration < 1e9 ? `of ${formatTime(status.duration)}` : '';

  let note = '';
  if (status && !hasTimeline) note = 'play/pause only';
  else if (status && session.locked) note = `offset ${video.offset >= 0 ? '+' : '−'}${Math.abs(video.offset).toFixed(2)}s`;
  part('.offset').textContent = note;

  const volume = part('.volume');
  volume.disabled = status?.volume === undefined;
  if (!volume.disabled && document.activeElement !== volume) volume.value = status.volume;

  for (const control of card.querySelectorAll('[data-step], .jump')) control.disabled = !hasTimeline;
  part('.play-one').disabled = !status;
  part('.play-one').textContent = status && !status.paused ? 'Pause' : 'Play';
  const view = describeView(video);
  const share = part('.share');
  share.hidden = !view.button;
  share.disabled = sharing.has(video) || !status?.seekable;
  if (view.button) {
    share.textContent = view.button;
    share.setAttribute('aria-label', `${view.button} for Video ${index + 1}`);
  }
  part('.see-help').textContent = view.help;
}

// ---------- Finding videos ----------

async function findVideos() {
  say('Looking for videos…');
  const [tabs, others] = await Promise.all([findTabVideos(), findOtherVideos()]);
  available = [...tabs, ...others.videos];
  session.videos.forEach(fillChoices);
  if (session.locked && !isReady()) await stopSync();

  element('helperText').textContent = others.helperRunning
    ? 'Other Windows apps: connected. Click “Find videos” and choose an app on a video card.'
    : 'To control another Windows video app, double-click Start-Helper.cmd in the TwinPlay folder, then click “Find videos”. The video stays in its own app.';
  element('helperText').hidden = !settings.helper;
  session.message = available.length > 0
    ? `Found ${available.length} video${available.length === 1 ? '' : 's'}. Choose one in each card.`
    : 'Paste a link into each card, or press play on your videos and click “Find videos”.';
}

// ---------- Saved watches ----------

// Called while watching, so the list always knows where you stopped.
async function save() {
  if (!session.locked || !isReady()) return;
  const videos = chosenVideos().map((video) => ({
    kind: video.source.kind,
    key: video.source.key,
    offset: video.offset,
    volume: video.status.volume,
  }));
  const name = chosenVideos().map((video) => video.source.label.split(' · ')[0].slice(0, 28)).join(' + ');
  if (await rememberWatch(videos, session.position, name)) return showWatches();

  // Only update the time, so a name being typed or a button being clicked isn't replaced.
  const id = videos.map((video) => video.key).join(' | ');
  const row = [...element('watches').children].find((each) => each.dataset.id === id);
  if (row) row.querySelector('.watch-time').textContent = formatTime(session.position);
}

let watchesSeen = false;
async function showWatches() {
  const watches = await listWatches();
  // Open the list on arrival when there is something to resume; after that it stays as the viewer left it.
  if (!watchesSeen && watches.length > 0) element('watchSection').open = true;
  watchesSeen = true;
  element('noWatches').hidden = watches.length > 0;
  element('clearWatches').hidden = watches.length === 0 || !element('confirmClear').hidden;
  if (watches.length === 0) element('confirmClear').hidden = true;
  element('watches').replaceChildren(...watches.map((watch) => {
    const row = element('watchTemplate').content.firstElementChild.cloneNode(true);
    row.dataset.id = watch.id;
    const name = row.querySelector('.watch-name');
    name.value = watch.name;
    name.onchange = () => inOrder(() => renameWatch(watch.id, name.value));
    row.querySelector('.watch-time').textContent = formatTime(watch.position);
    row.querySelector('.resume').onclick = () => resume(watch.id);
    row.querySelector('.forget').onclick = () => inOrder(async () => {
      await deleteWatch(watch.id);
      await showWatches();
    });
    const activeWatch = () => session.locked && isReady()
      && chosenVideos().map((video) => video.source.key).join(' | ') === watch.id;
    const refreshDetails = async () => {
      await showWatches();
      const updated = [...element('watches').children].find((item) => item.dataset.id === watch.id);
      if (updated) updated.querySelector('.bookmarks').open = true;
    };
    row.querySelector('.preset-save').textContent = watch.preset ? 'Replace sync preset' : 'Save sync preset';
    row.querySelector('.preset-apply').hidden = !watch.preset;
    row.querySelector('.preset-delete').hidden = !watch.preset;
    row.querySelector('.preset-save').onclick = () => inOrder(async () => {
      if (!activeWatch()) { say('Resume this watch before saving a preset.'); return; }
      await savePreset(watch.id, chosenVideos().map((video) => video.offset));
      await refreshDetails();
      say('Sync preset saved.');
    });
    row.querySelector('.preset-apply').onclick = () => inOrder(async () => {
      if (!activeWatch()) { say('Resume this watch before applying its preset.'); return; }
      if (watch.preset.offsets.length !== chosenVideos().length) {
        say('This preset does not match the selected videos.');
        return;
      }
      await sync.restore(watch.preset.offsets, session.position);
      await save();
      say('Preset applied. Press Play to continue.');
    });
    row.querySelector('.preset-delete').onclick = () => inOrder(async () => {
      await deletePreset(watch.id);
      await refreshDetails();
      say('Sync preset deleted.');
    });
    row.querySelector('.bookmark-add').onclick = () => inOrder(async () => {
      if (!activeWatch()) { say('Resume this watch before saving a bookmark.'); return; }
      const input = row.querySelector('.bookmark-name');
      const label = input.value.trim();
      if (!label) { say('Give the bookmark a name first.'); return; }
      await addBookmark(watch.id, { id: crypto.randomUUID(), name: label, position: session.position });
      await refreshDetails();
      say('Bookmark saved.');
    });
    const list = row.querySelector('.bookmark-list');
    for (const bookmark of watch.bookmarks ?? []) {
      const item = document.createElement('div');
      const jump = document.createElement('button');
      jump.type = 'button';
      jump.textContent = `${bookmark.name} · ${formatTime(bookmark.position)}`;
      jump.onclick = () => inOrder(async () => {
        if (!activeWatch()) { say('Resume this watch before using its bookmarks.'); return; }
        await sync.jumpTo(bookmark.position);
      });
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'quiet';
      remove.textContent = 'Delete';
      remove.setAttribute('aria-label', `Delete bookmark ${bookmark.name}`);
      remove.onclick = () => inOrder(async () => {
        await deleteBookmark(watch.id, bookmark.id);
        await refreshDetails();
        say('Bookmark deleted.');
      });
      item.append(jump, remove);
      list.append(item);
    }
    return row;
  }));
}

// Clearing everything asks first, because it can't be undone.
function askToClear(asking) {
  element('confirmClear').hidden = !asking;
  element('clearWatches').hidden = asking;
  element(asking ? 'keepWatches' : 'clearWatches').focus();
}
element('clearWatches').onclick = () => askToClear(true);
element('keepWatches').onclick = () => askToClear(false);
element('clearAll').onclick = () => inOrder(async () => {
  await clearWatches();
  element('confirmClear').hidden = true;
  await showWatches();
  say(session.locked
    ? 'Cleared. The sync you’re watching now is saved again while it stays locked.'
    : 'Recent watches cleared.');
});

// Reopen a saved watch's videos and line them up as before.
async function resume(id) {
  const watch = (await listWatches()).find((each) => each.id === id);
  if (!watch) return;
  say('Reopening your videos… press play on any that don’t start by themselves.');

  const found = [];
  for (const saved of watch.videos) {
    let source = null;
    if (saved.kind === 'here') {
      source = session.videos.map((video) => video.source).find((each) =>
        each?.kind === 'here' && each.key === saved.key && !found.includes(each)) ?? null;
      if (!source && saved.key.startsWith('local:')) {
        const name = saved.key.slice('local:'.length, saved.key.lastIndexOf(':'));
        say(`Choose “${name}” with “Open file” on a card, then click “Resume” again.`);
        return;
      }
      source ??= await createPlayer(saved.key, {
        name: decodeURIComponent(new URL(saved.key).pathname.split('/').pop()),
        key: saved.key,
        holder: element('loading'),
      }).catch(() => null);
    } else if (saved.kind === 'tab') {
      const open = (await chrome.tabs.query({})).find((tab) =>
        tab.url === saved.key && !found.some((other) => other.tabId === tab.id));
      const tab = open ?? await openTab(saved.key);
      if (tab.discarded) await chrome.tabs.reload(tab.id);
      source = await waitForVideo(tab.id);
    } else {
      source = (await findOtherVideos()).videos.find((video) => video.key === saved.key) ?? null;
      if (source) available.push(source);
    }
    if (!source) {
      say('One video didn’t load. Press play on it, then click “Resume” again.');
      return;
    }
    found.push(source);
  }

  inOrder(async () => {
    await stopSync();
    // A player may be moving to another card; don't let it be closed on the way.
    for (const video of session.videos) {
      if (video.source?.kind !== 'here' || !found.includes(video.source)) continue;
      waveforms.clear(video);
      video.source = video.status = null;
    }
    while (session.videos.length < found.length) addCard();
    while (session.videos.length > Math.max(2, found.length)) await removeCard(session.videos.at(-1));
    for (const [i, video] of session.videos.entries()) await choose(video, found[i] ?? null);
    session.videos.forEach(fillChoices);
    if (!isReady()) {
      session.message = 'One video stopped responding. Click “Resume” again.';
      return;
    }
    await sync.restore(watch.videos.map((video) => video.offset), watch.position);
    for (const [i, video] of chosenVideos().entries()) {
      const { volume } = watch.videos[i];
      if (volume !== undefined) await sync.send(video, { volume });
    }
    await updateTabKeys();
  });
}

// ---------- Keys inside the video tabs ----------

// While locked, make Space etc. in a video tab control everything.
async function updateTabKeys() {
  const tabIds = new Set(chosenVideos().filter((v) => v.source.kind === 'tab').map((v) => v.source.tabId));
  await Promise.all([...tabIds].map((tabId) => chrome.scripting.executeScript({
    target: { tabId, allFrames: true },
    injectImmediately: true,
    func: hookKeys,
    args: [session.locked, shortcuts.forTabs()],
  }).catch(() => {}))); // the tab may have just been closed
}

async function stopSync() {
  sync.unlock();
  await updateTabKeys();
}

// ---------- Window arranging ----------

// First video large on the left, the others stacked on the right.
async function sideBySide() {
  const tabIds = [...new Set(chosenVideos().filter((v) => v.source.kind === 'tab').map((v) => v.source.tabId))];
  if (tabIds.length === 0) {
    session.message = 'Pick a browser video first.';
    return;
  }
  const { availWidth, availHeight } = screen;
  const mainWidth = tabIds.length > 1 ? Math.round(availWidth * 0.65) : availWidth;
  const smallHeight = Math.floor(availHeight / Math.max(tabIds.length - 1, 1));

  for (const [i, tabId] of tabIds.entries()) {
    const bounds = i === 0
      ? { left: 0, top: 0, width: mainWidth, height: availHeight }
      : { left: mainWidth, top: smallHeight * (i - 1), width: availWidth - mainWidth, height: smallHeight };
    const tab = await chrome.tabs.get(tabId);
    const neighbours = await chrome.tabs.query({ windowId: tab.windowId });
    if (neighbours.length > 1) await chrome.windows.create({ tabId, ...bounds });
    else await chrome.windows.update(tab.windowId, { ...bounds, state: 'normal' });
  }
}

// ---------- Buttons and keys ----------

const actions = {
  toggle: () => sync.togglePlay(),
  back: () => sync.skip(-10),
  forward: () => sync.skip(10),
  earlier: () => sync.nudge(lastTouched ?? session.videos[1], -0.1),
  later: () => sync.nudge(lastTouched ?? session.videos[1], 0.1),
  swap: () => sync.swapVolumes(),
  tap: async () => {
    if (!(await tap())) return;
    await updateTabKeys();
  },
};

function act(name) {
  inOrder(async () => {
    await actions[name]?.();
    await save();
  });
}

element('find').onclick = () => inOrder(findVideos);
element('add').onclick = () => inOrder(async () => { await stopSync(); addCard(); });
element('arrange').onclick = () => inOrder(sideBySide);
for (const id of ['toggle', 'back', 'forward', 'swap']) element(id).onclick = () => act(id);

element('lock').onclick = () => inOrder(async () => {
  await cancelTapping();
  if (session.locked) {
    await sync.setPlaying(false);
    await save();
    await stopSync();
    session.message = 'Unlocked. Line them up again, then lock.';
  } else {
    await sync.lock();
    await updateTabKeys();
    await save();
  }
});

element('tap').onclick = () => inOrder(async () => {
  await stopSync();
  session.message = await startTapping() ? '' : 'Tap to sync needs two videos with a timeline.';
});
element('tapNow').onclick = () => act('tap');
element('tapCancel').onclick = () => inOrder(cancelTapping);

for (const button of document.querySelectorAll('[data-zoom]')) {
  button.onclick = () => {
    for (const other of document.querySelectorAll('[data-zoom]')) other.ariaPressed = String(other === button);
    timeline.setZoom(Number(button.dataset.zoom));
  };
}

const screens = createScreens(element('screens'), {
  onTouch: (id) => {
    lastTouched = session.videos.find((video) => video.id === id) ?? lastTouched;
  },
  onError: (message) => say(message),
  onStopSharing: (id) => stopSharing(session.videos.filter((video) => video.id === id)),
});
element('resetScreens').onclick = () => screens.reset();

function stopSharing(videos) {
  const live = videos.filter((video) => waveforms.liveStream(video));
  for (const video of live) {
    waveforms.stop(video);
  }
  if (live.length) say('Sharing stopped. The sound wave collected so far is still on the timeline.');
}
element('stopSharing').onclick = () => stopSharing(session.videos);

// The window itself goes full screen: page-level full screen doesn't reliably enlarge a popup window.
let stateBeforeFullscreen = 'normal';
async function showFullscreenState() {
  const { state } = await chrome.windows.getCurrent();
  element('fullscreen').textContent = state === 'fullscreen' ? 'Exit full screen (Esc)' : 'Full screen';
  return state;
}
async function toggleFullscreen(onlyExit = false) {
  try {
    const current = await chrome.windows.getCurrent();
    const full = current.state === 'fullscreen';
    if (onlyExit && !full) return;
    if (!full) stateBeforeFullscreen = current.state === 'maximized' ? 'maximized' : 'normal';
    await chrome.windows.update(current.id, { state: full ? stateBeforeFullscreen : 'fullscreen' });
    await showFullscreenState();
  } catch (error) {
    say(`Full screen isn’t available: ${error.message}`);
  }
}
element('fullscreen').onclick = () => toggleFullscreen();
// The window can also change state from outside, for example with F11.
window.addEventListener('resize', () => showFullscreenState().catch(() => {}));

// Created before the key handlers below, so choosing a new key never triggers an action.
const shortcuts = createShortcuts({
  list: element('shortcutList'),
  reset: element('resetShortcuts'),
  onChange: () => { showKeys(); inOrder(updateTabKeys); },
  onMessage: say,
});

function showKeys() {
  for (const each of document.querySelectorAll('[data-key]')) each.textContent = shortcuts.label(each.dataset.key);
  element('back').title = `Back 10 seconds (${shortcuts.label('back')})`;
  element('forward').title = `Forward 10 seconds (${shortcuts.label('forward')})`;
  element('toggle').title = `Play or pause all (${shortcuts.label('toggle')})`;
  element('swap').title = `Change which video is loud (${shortcuts.label('swap')})`;
}
showKeys();

element('changeKeys').onclick = () => {
  const panel = element('shortcuts');
  panel.hidden = !panel.hidden;
  element('changeKeys').setAttribute('aria-expanded', String(!panel.hidden));
  if (!panel.hidden) {
    showGlobalKeys();
    panel.scrollIntoView({ block: 'nearest' });
  }
};

// The browser owns shortcuts that work in other apps, so show what it has and link there.
async function showGlobalKeys() {
  const commands = await chrome.commands.getAll();
  const keys = commands.filter((each) => each.name.startsWith('toggle') && each.shortcut)
    .map((each) => each.shortcut);
  for (const each of document.querySelectorAll('[data-global]')) each.textContent = keys.join(' or ') || 'not set';
}
showGlobalKeys();
window.addEventListener('focus', showGlobalKeys);
element('globalKeys').onclick = () => chrome.tabs.create({ url: 'chrome://extensions/shortcuts' });

element('supportReport').onclick = () => {
  const videos = chosenVideos();
  const lines = [
    `TwinPlay ${chrome.runtime.getManifest().version}`,
    `Brightness: ${element('theme').value}%`,
    `Sync: ${session.recovering ? 'recovering' : session.buffering ? 'buffering' : session.locked ? 'locked' : 'unlocked'}`,
    `Playback: ${session.playing ? 'playing' : 'paused'}`,
    `Selected videos: ${videos.length}`,
    ...videos.map((video, index) => {
      const status = video.status;
      return `Video ${index + 1}: type=${video.source.kind}, responding=${Boolean(status)}, seekable=${Boolean(status?.seekable)}, ready=${Boolean(status?.ready)}, sharing=${Boolean(waveforms.isCapturing(video))}`;
    }),
  ];
  element('supportText').textContent = lines.join('\n');
};

element('dismissGuide').onclick = () => {
  element('guide').hidden = true;
  chrome.storage.local.set({ guideSeen: true });
};
element('help').onclick = () => {
  element('guide').hidden = false;
  element('guide').scrollIntoView({ block: 'nearest' });
};
chrome.storage.local.get('guideSeen').then(({ guideSeen }) => {
  if (!guideSeen) element('guide').hidden = false;
});

const timeline = createTimeline(element('timeline'), {
  formatTime,
  onSeek: (position) => inOrder(async () => {
    if (!session.locked) return;
    await sync.jumpTo(position);
    await save();
  }),
  onShift: (id, seconds) => inOrder(async () => {
    const video = session.videos.find((each) => each.id === id);
    if (!video) return;
    await sync.shift(video, seconds);
    await save();
  }),
});

let themeChanged = false;
let themeWriting = Promise.resolve();
let accent = null;
let accentChanged = false;
const isColor = (value) => /^#[0-9a-f]{6}$/i.test(value);
const savedThemes = { dark: 0, dim: 7.5, light: 100 };
function mixThemeColor(first, last, amount) {
  return first.map((value, index) => value * (1 - amount) + last[index] * amount);
}
function rgb(hex) {
  return [1, 3, 5].map((index) => parseInt(hex.slice(index, index + 2), 16));
}
function luminance(color) {
  return color.map((value) => value / 255)
    .map((value) => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4)
    .reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index], 0);
}
function contrast(first, second) {
  const [high, low] = [luminance(first), luminance(second)].sort((a, b) => b - a);
  return (high + 0.05) / (low + 0.05);
}
function cssColor(color) {
  return `rgb(${color.map((value) => value.toFixed(2)).join(', ')})`;
}
function readableColor(color, backgrounds, foreground, minimum = 4.55) {
  let result = color;
  for (let amount = 0; amount <= 1; amount += 0.01) {
    result = mixThemeColor(color, foreground, Math.min(amount, 1));
    if (backgrounds.every((background) => contrast(result, background) >= minimum)) return result;
  }
  return foreground;
}
function setTheme(brightness) {
  const amount = brightness / 100;
  const spread = Math.max(0, Math.min(1, Math.max((0.3 - amount) / 0.3, (amount - 0.7) / 0.3)));
  const center = mixThemeColor(rgb('#1a1a22'), rgb('#fffaf1'), amount);
  const colors = [
    ['#101015', '#f4efe4'], ['#1a1a22', '#fffaf1'], ['#262631', '#ebe4d8'],
  ].map(([first, last]) => mixThemeColor(center, mixThemeColor(rgb(first), rgb(last), amount), spread));
  const black = [0, 0, 0];
  const white = [255, 255, 255];
  const minimumContrast = (foreground) => Math.min(...colors.map((color) => contrast(foreground, color)));
  const foreground = minimumContrast(black) > minimumContrast(white) ? black : white;
  const theme = foreground === black ? 'light' : 'dim';
  currentTheme = theme;
  const root = document.documentElement;
  root.dataset.theme = theme;
  ['--ground', '--surface', '--raised'].forEach((name, index) =>
    root.style.setProperty(name, cssColor(colors[index])));
  const darkText = foreground === black;
  root.style.setProperty('--line', cssColor(readableColor(colors[1], colors, foreground, 3.4)));
  root.style.setProperty('--hover', cssColor(mixThemeColor(colors[2], darkText ? white : black, 0.1)));
  const adjusted = (hex) => readableColor(rgb(hex), colors, foreground);
  const text = adjusted(darkText ? '#20212b' : '#f1f0f6');
  const soft = adjusted(darkText ? '#4e5060' : '#d1cfdd');
  root.style.setProperty('--text', cssColor(text));
  root.style.setProperty('--soft', cssColor(soft));
  for (const [name, dark, light] of [
    ['--good', '#6fe08a', '#17703a'], ['--warn', '#ffc95c', '#835400'],
    ['--bad', '#ff6f7d', '#ae213e'], ['--accent', accent ?? '#b9f55a', accent ?? '#436e09'],
  ]) root.style.setProperty(name, cssColor(adjusted(darkText ? light : dark)));
  root.style.setProperty('--on-accent', darkText ? '#fff' : '#000');
  root.style.setProperty('--accent-hover', getComputedStyle(root).getPropertyValue('--accent'));
  root.style.setProperty('--playhead', cssColor(foreground));
  root.style.setProperty('--on-playhead', darkText ? '#fff' : '#000');
  root.style.setProperty('--bar-tint', `${13 * spread}%`);
  videoColors = (darkText ? LIGHT_COLORS : COLORS).map((color) => cssColor(adjusted(color)));
  element('theme').value = brightness;
  element('accent').value = accent ?? (darkText ? '#436e09' : '#b9f55a');
  element('theme').setAttribute('aria-valuetext', `${brightness}%`);
  for (const [video, card] of cards) {
    video.color = colorFor(video.id);
    card.style.setProperty('--video', video.color);
  }
  draw();
}
element('theme').oninput = (event) => {
  themeChanged = true;
  const brightness = Number(event.target.value);
  setTheme(brightness);
  const theme = currentTheme;
  themeWriting = themeWriting.then(() => chrome.storage.local.set({ theme, brightness }))
    .catch((error) => say(`Couldn’t save the theme: ${error.message}`));
};
element('accent').oninput = (event) => {
  accentChanged = true;
  accent = event.target.value;
  const chosen = accent;
  setTheme(Number(element('theme').value));
  themeWriting = themeWriting.then(() => chrome.storage.local.set({ accent: chosen }))
    .catch((error) => say(`Couldn’t save the accent colour: ${error.message}`));
};
document.addEventListener('look-reset', () => {
  themeChanged = accentChanged = true;
  accent = null;
  setTheme(0);
  themeWriting = themeWriting.then(() => chrome.storage.local.set({ theme: currentTheme, brightness: 0 }))
    .then(() => chrome.storage.local.remove('accent'))
    .catch((error) => say(`Couldn’t reset the colours: ${error.message}`));
});
chrome.storage.local.get(['theme', 'brightness', 'accent']).then(({ theme, brightness, accent: saved }) => {
  if (!accentChanged && isColor(saved)) accent = saved;
  if (themeChanged) setTheme(Number(element('theme').value));
  else if (Number.isFinite(brightness) && brightness >= 0 && brightness <= 100) setTheme(brightness);
  else if (Object.hasOwn(savedThemes, theme)) setTheme(savedThemes[theme]);
  else setTheme(0);
}).catch((error) => say(`Couldn’t load the theme: ${error.message}`));

let timelineViewChanged = false;
let timelineViewWriting = Promise.resolve();
function setTimelineView(view) {
  element('timeline').dataset.view = view;
  for (const button of document.querySelectorAll('[data-timeline-view]')) {
    button.ariaPressed = String(button.dataset.timelineView === view);
  }
  timeline.refresh();
}
for (const button of document.querySelectorAll('[data-timeline-view]')) {
  button.onclick = () => {
    timelineViewChanged = true;
    const view = button.dataset.timelineView;
    setTimelineView(view);
    timelineViewWriting = timelineViewWriting.then(() => chrome.storage.local.set({ timelineView: view }))
      .catch((error) => say(`Couldn’t save the timeline display: ${error.message}`));
  };
}
chrome.storage.local.get('timelineView').then(({ timelineView }) => {
  if (!timelineViewChanged && ['full', 'compact', 'hidden'].includes(timelineView)) {
    setTimelineView(timelineView);
  }
}).catch((error) => say(`Couldn’t load the timeline display: ${error.message}`));

element('vlcPassword').onchange = () => {
  settings.vlcPassword = element('vlcPassword').value;
  chrome.storage.local.set({ vlcPassword: settings.vlcPassword });
  inOrder(findVideos);
};

// Keys pressed in this window.
window.addEventListener('keydown', (event) => {
  if (element('egg').open) return; // Escape there closes the surprise, not full screen
  if (event.key === 'Escape' && !document.fullscreenElement) toggleFullscreen(true);
});
showFullscreenState().catch(() => {});
for (const type of ['keydown', 'keyup']) {
  window.addEventListener(type, (event) => {
    const action = shortcuts.actionFor(event.code);
    if (!action || event.ctrlKey || event.altKey || event.metaKey) return;
    if (element('egg').open || event.target.matches('input, select, #twins')) return;
    if (event.target.closest('.screen-controls, .screen-layout-head, #overlayHelp, #guide, #shortcuts, .keys, #watchSection, .timeline-view')) return;
    // Before locking, a focused player keeps its own Space and arrow keys.
    if (event.target.matches('video') && !session.locked && action !== 'tap') return;
    event.preventDefault(); // also stops Space from "clicking" the focused button
    if (type === 'keydown' && !(event.repeat && ['toggle', 'swap', 'tap'].includes(action))) act(action);
  }, true);
}

// Keys pressed in video tabs, and the global shortcuts.
chrome.runtime.onMessage.addListener((message) => {
  if (message.twinplay) act(message.twinplay);
});

// ---------- Start ----------

let ticks = 0;
setInterval(() => {
  if (waiting > 0) return;
  inOrder(async () => {
    await sync.update();
    ticks++;
    if (ticks % 5 === 0) {
      await updateTabKeys();
      await save();
    }
  });
}, 400);

addCard();
addCard();
showWatches();
inOrder(async () => {
  const stored = await chrome.storage.local.get('vlcPassword');
  settings.vlcPassword = stored.vlcPassword ?? '';
  element('vlcPassword').value = settings.vlcPassword;
  // The Windows helper isn't part of the store package; only mention it when it's there.
  settings.helper = await fetch(chrome.runtime.getURL('Start-Helper.cmd')).then((r) => r.ok, () => false);
  if (!settings.helper) element('otherApps').textContent = 'VLC';
  await findVideos();
});
