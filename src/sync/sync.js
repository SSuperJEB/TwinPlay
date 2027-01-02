// THE SYNC ENGINE
//
// The whole idea: there is one shared clock, called `position` (in seconds).
// Every video remembers its own `offset` from that clock:
//
//        where a video should be  =  position + its offset
//
// Example: the reaction has a 90 second intro before the movie starts.
// Movie offset = 0, reaction offset = +90. At position 10, the movie shows
// 0:10 and the reaction shows 1:40.
//
// This file knows nothing about buttons or screens; panel.js does that part.

import { readOrControl, TIMING, findTabVideos } from './sources.js';

export const session = {
  videos: [],       // one entry per card on screen
  position: 0,      // the shared clock
  locked: false,    // true once the offsets have been recorded
  playing: false,   // what the user wants, even if a video is still buffering
  buffering: false, // true while we hold everything for a slow video
  recovering: false, // a lost player must return before resuming
  ignorePlayerChangesUntil: 0,
  message: '',      // shown to the user
};

export function createVideo() {
  return {
    source: null,          // which tab / VLC / app this is
    status: null,          // latest time, duration, paused, and so on
    offset: 0,
    shouldBePlaying: false,
    correctingUntil: 0,
  };
}

// ---------- Questions about the session ----------

export const chosenVideos = () => session.videos.filter((video) => video.source);

export function isReady() {
  const chosen = chosenVideos();
  return chosen.length >= 2 && chosen.every((video) => video.status);
}

// Some Windows apps don't say where they are, so they can only play and pause.
export const videosWithTimeline = () => chosenVideos().filter((video) => video.status?.seekable);

export function disconnectMessage(source) {
  if (source.kind === 'vlc') return 'VLC isn’t responding. Check the VLC setup below.';
  if (source.kind === 'app') return 'This app isn’t responding. Open the app again.';
  if (source.kind === 'here') {
    return source.key?.startsWith('local:')
      ? 'This file isn’t responding. Choose “Open file” again.'
      : 'This video isn’t responding. Open its link again.';
  }
  return 'This video tab isn’t responding. Click “Find videos” to choose it again.';
}

export function driftStatus(video) {
  if (!video.status?.seekable || !session.locked) return null;
  if (session.playing && Date.now() < video.correctingUntil) return 'Correcting';
  return Math.abs(video.status.time - (session.position + video.offset)) < 0.35
    ? 'Synced' : 'Slightly off';
}

// The earliest and latest positions where at least one video has something to show.
export function timelineRange() {
  const videos = videosWithTimeline();
  if (videos.length === 0) return { start: 0, end: 1e9 };
  return {
    start: Math.min(...videos.map((video) => -video.offset)),
    end: Math.max(...videos.map((video) => video.status.duration - video.offset)),
  };
}

// Is this video on screen at the current position, or is it not started / already over?
export function hasContentNow(video) {
  if (!video.status.seekable) return true;
  const time = session.position + video.offset;
  return time >= -0.05 && time < video.status.duration - 0.5;
}

function timeWithinVideo(video, time) {
  return Math.min(Math.max(time, 0), video.status.duration - 0.05);
}

// ---------- Talking to one video ----------

export async function send(video, command = {}) {
  if (!video.source) return null;
  if (command.play) video.shouldBePlaying = true;
  if (command.pause) video.shouldBePlaying = false;
  video.status = await readOrControl(video.source, command);
  if (video.status?.error === 'blocked') {
    session.message = 'A site blocked autoplay. Click inside that video once, then try again.';
  }
  return video.status;
}

const sendToAll = (command) => Promise.all(chosenVideos().map((video) => send(video, command)));

// Players take a moment to react. Until then, don't mistake old news for the user clicking.
function waitForPlayersToCatchUp() {
  const delays = chosenVideos().map((video) => TIMING[video.source.kind].reactionTime);
  session.ignorePlayerChangesUntil = Date.now() + Math.max(0, ...delays);
}

// ---------- Things the user can do ----------

export async function lock() {
  await sendToAll({ pause: true });
  await Promise.all(chosenVideos().map((video) => send(video, video.source.kind === 'app' ? {} : { speed: 1 })));
  if (!isReady()) {
    const missing = chosenVideos().find((video) => !video.status);
    session.message = missing ? disconnectMessage(missing.source) : 'Choose at least two videos first.';
    return;
  }

  // Wherever the videos are right now is how they belong together.
  const [first] = videosWithTimeline();
  session.position = first ? first.status.time : 0;
  for (const video of chosenVideos()) {
    video.offset = video.status.seekable ? video.status.time - session.position : 0;
    video.correctingUntil = 0;
  }
  session.locked = true;
  session.playing = false;
  session.buffering = false;
  session.recovering = false;
  session.message = 'Locked! Space now controls everything.';
  waitForPlayersToCatchUp();
}

export function unlock() {
  session.locked = false;
  session.playing = false;
  session.buffering = false;
  session.recovering = false;
}

// Bring back offsets saved earlier.
export async function restore(offsets, position) {
  chosenVideos().forEach((video, i) => { video.offset = offsets[i]; });
  session.locked = true;
  session.playing = false;
  session.recovering = false;
  await jumpTo(position);
  session.message = 'Restored where you left off.';
}

// Lock using offsets that are already set on each video.
export async function lockAt(position) {
  session.locked = true;
  session.playing = false;
  session.buffering = false;
  session.recovering = false;
  await jumpTo(position);
  session.message = 'Lined up and locked. Press Space to watch.';
}

// Slide one video along the timeline. A positive number makes it run later.
export async function shift(video, seconds) {
  if (!video.status?.seekable) return;
  if (session.locked) {
    await setPlaying(false);
    video.offset -= seconds;
    await jumpTo(session.position);
  } else {
    await send(video);
    await send(video, { seek: timeWithinVideo(video, video.status.time - seconds) });
  }
}

// Change which video is the loud one.
export async function swapVolumes() {
  const videos = chosenVideos().filter((video) => video.status?.volume !== undefined);
  if (videos.length < 2) return;
  const levels = videos.map((video) => video.status.volume);
  const allAlike = Math.max(...levels) - Math.min(...levels) < 0.05;
  const next = levels.map((level, i) => {
    if (allAlike) return i === 0 ? level : level * 0.25;
    return levels.at(i - 1);
  });
  await Promise.all(videos.map((video, i) => send(video, { volume: next[i] })));
}

export async function setPlaying(playing) {
  if (!session.locked || !isReady()) return;
  session.playing = playing;
  session.buffering = false;

  // Pressing play at the very end starts over.
  const { start, end } = timelineRange();
  if (playing && session.position >= end - 0.5) await jumpTo(start);

  waitForPlayersToCatchUp();
  await Promise.all(chosenVideos().map((video) =>
    send(video, playing && hasContentNow(video) ? { play: true } : { pause: true })));
  if (!playing) await confirmPaused();

  // Note exactly where we stopped (the clock may be a fraction of a second old).
  const leader = playing ? null : leaderOf(chosenVideos().filter((video) => video.status && hasContentNow(video)));
  if (leader) session.position = leader.status.time - leader.offset;
}

// A pause that didn't take gets one more try, then the user is told.
async function confirmPaused() {
  await Promise.all(chosenVideos().map(async (video) => {
    if (video.status?.paused) return;
    await send(video, { pause: true });
    if (video.status?.paused) return;
    // Still owed a pause, so its playing isn't mistaken for the user pressing play.
    video.shouldBePlaying = true;
    session.message = video.status
      ? 'One video didn’t pause. Pause it in its own player.'
      : disconnectMessage(video.source);
  }));
}

export const togglePlay = () => setPlaying(!session.playing);

// Move every video together.
export async function jumpTo(position) {
  const { start, end } = timelineRange();
  session.position = Math.min(Math.max(position, start), end);
  // If we were playing, update() restarts everything once all videos have loaded.
  session.buffering = session.playing;
  waitForPlayersToCatchUp();
  await Promise.all(chosenVideos().map((video) => {
    const command = { pause: true };
    if (video.status.seekable) command.seek = timeWithinVideo(video, session.position + video.offset);
    return send(video, command);
  }));
}

export async function skip(seconds) {
  if (session.locked) await jumpTo(session.position + seconds);
}

// Shift ONE video slightly relative to the others, without pausing.
export async function nudge(video, seconds) {
  if (!session.locked || !video?.status?.seekable) return;
  video.offset += seconds;
  waitForPlayersToCatchUp();
  // Move relative to where it is this instant, not to the last clock reading.
  await send(video);
  const time = video.status.time + seconds;
  if (time >= 0 && time < video.status.duration) await send(video, { seek: time });
}

// The −10s … +10s buttons on a card.
export async function stepOne(video, seconds) {
  if (session.locked) await setPlaying(false);
  await send(video);
  await moveOne(video, Math.max(0, video.status.time + seconds));
}

// Move ONE video to a new time. If locked, this changes its offset.
export async function moveOne(video, newTime) {
  if (!video.status?.seekable) return;
  if (session.locked) {
    await setPlaying(false);
    video.offset = newTime - session.position;
    waitForPlayersToCatchUp();
  }
  await send(video, { seek: newTime });
}

export async function toggleOne(video) {
  await send(video);
  await send(video, video.status?.paused ? { play: true } : { pause: true });
}

// ---------- Keeping things in sync (runs a few times a second) ----------

let lastUpdate = Date.now();

export async function update() {
  const secondsPassed = (Date.now() - lastUpdate) / 1000;
  lastUpdate = Date.now();

  const videos = chosenVideos();
  await Promise.all(videos.map((video) => send(video)));
  if (session.locked && videos.some((video) => !video.status)) {
    if (!session.recovering) {
      const current = videos.filter((video) => video.status && hasContentNow(video));
      const leader = leaderOf(current);
      if (leader && session.playing && !session.buffering) session.position = leader.status.time - leader.offset;
      session.playing = false;
      session.buffering = false;
      session.recovering = true;
    }
    await Promise.all(videos.filter((video) => video.status && !video.status.paused)
      .map((video) => send(video, { pause: true })));
  }
  let replaced = false;
  for (const video of videos.filter((video) => !video.status)) {
    replaced = (await reconnect(video)) || replaced;
  }
  const missing = videos.find((video) => !video.status);
  if (missing) session.message = disconnectMessage(missing.source);

  if (!session.locked || !isReady()) return;
  if (session.recovering) {
    await jumpTo(session.position);
    if (isReady()) {
      session.recovering = false;
      session.message = 'Videos reconnected and paused. Press Play to continue.';
    }
    return;
  }
  if (replaced) await jumpTo(session.position);
  else if (session.playing) await keepPlayingInSync(secondsPassed);
  else await watchWhilePaused();
}

// Reloading a page creates a new video player, so go and find it again.
async function reconnect(video) {
  if (video.source.kind === 'tab') {
    const matches = (await findTabVideos()).filter((v) => v.tabId === video.source.tabId && v.duration);
    if (matches.length === 1) {
      video.source = matches[0];
      return Boolean(await send(video));
    }
  }
  return false;
}

// The video whose clock we trust the most.
function leaderOf(videos) {
  return videos
    .filter((video) => video.status.seekable)
    .sort((a, b) => TIMING[a.source.kind].seekIfOffBy - TIMING[b.source.kind].seekIfOffBy)[0];
}

const playersHaveCaughtUp = () => Date.now() > session.ignorePlayerChangesUntil;

async function watchWhilePaused() {
  if (!playersHaveCaughtUp()) return;
  const current = chosenVideos().filter(hasContentNow);
  // Someone pressed play inside one of the players: start the others too.
  for (const video of current) {
    if (video.status.paused) video.shouldBePlaying = false;
  }
  if (current.some((video) => !video.status.paused && !video.shouldBePlaying)) {
    await setPlaying(true);
    return;
  }
  const leader = leaderOf(current);
  if (leader) session.position = leader.status.time - leader.offset;
}

async function keepPlayingInSync(secondsPassed) {
  const current = chosenVideos().filter(hasContentNow);
  const leader = leaderOf(current);

  // Nobody can tell us the time, so count it ourselves.
  if (!leader) {
    if (session.position >= timelineRange().end - 0.5) {
      await setPlaying(false);
      return;
    }
    session.position += secondsPassed;
  }

  // 1. If any video is still loading, everyone else waits for it.
  if (current.some((video) => !video.status.ready)) {
    session.buffering = true;
    session.message = 'Buffering… holding the others.';
    await Promise.all(current.map((video) => {
      if (video.status.ready) return send(video, { pause: true });
      // Some players only keep loading while they are "playing".
      return video.status.paused ? send(video, { play: true }) : null;
    }));
    return;
  }

  // 2. Someone paused inside one of the players: pause the others too.
  const userPaused = current.some((video) =>
    video.shouldBePlaying && video.status.paused && video.status.time < video.status.duration - 1);
  if (userPaused && !session.buffering && playersHaveCaughtUp()) {
    await setPlaying(false);
    return;
  }

  if (session.buffering) {
    session.buffering = false;
    session.message = 'Synced.';
  }
  if (leader) session.position = leader.status.time - leader.offset;

  // 3. Start, stop or correct each video so it matches the shared clock.
  for (const video of chosenVideos()) {
    if (!hasContentNow(video)) {
      if (!video.status.paused) await send(video, { pause: true });
    } else if (video.status.paused) {
      // Just after a play or seek, a video we started may have been paused by
      // the user. Don't restart it; step 2 pauses the rest once things settle.
      if (!video.shouldBePlaying || playersHaveCaughtUp()) await start(video);
    } else if (leader && video !== leader && video.status.seekable && playersHaveCaughtUp()) {
      await correctDrift(video, leader.status.speed);
    }
  }
}

async function start(video) {
  const target = session.position + video.offset;
  const command = { play: true };
  if (video.status.seekable && Math.abs(video.status.time - target) > 0.3) {
    command.seek = timeWithinVideo(video, target);
  }
  await send(video, command);
  waitForPlayersToCatchUp();
}

// Small differences: speed up or slow down a touch (you won't notice).
// Big differences: jump.
async function correctDrift(video, normalSpeed) {
  const target = session.position + video.offset;
  const ahead = video.status.time - target; // negative means it is behind
  const timing = TIMING[video.source.kind];

  if (Math.abs(ahead) > timing.seekIfOffBy) {
    const status = await send(video, { seek: timeWithinVideo(video, target) });
    if (status && !status.error) video.correctingUntil = Date.now() + Math.max(1000, timing.reactionTime);
    waitForPlayersToCatchUp();
  } else if (Math.abs(ahead) > timing.adjustSpeedIfOffBy) {
    const status = await send(video, { speed: normalSpeed * (ahead > 0 ? 0.92 : 1.08) });
    if (status && !status.error) video.correctingUntil = Date.now() + Math.max(1000, timing.reactionTime);
  } else if (video.status.speed !== normalSpeed && video.source.kind !== 'app') {
    await send(video, { speed: normalSpeed });
  }
}
