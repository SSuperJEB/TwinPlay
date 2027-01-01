// TAP TO SYNC: play each video in turn and tap when you hear the same line.
// Because you react about equally late every time, the delay mostly cancels out.

import * as sync from './sync.js';

let taps = null; // { videos, times } while tapping, otherwise null

export const isTapping = () => taps !== null;

// The words to show while tapping.
export function tapInstructions(nameOf) {
  const video = taps.videos[taps.times.length];
  return taps.times.length === 0
    ? `${nameOf(video)} is playing. When you hear a line you’ll recognise, press Tap.`
    : `Now ${nameOf(video)} is playing. Press Tap when it reaches that same line.`;
}

export async function startTapping() {
  const videos = sync.videosWithTimeline();
  if (videos.length < 2) return false;
  await Promise.all(videos.map((video) => sync.send(video, { pause: true })));
  taps = { videos, times: [] };
  await sync.send(videos[0], { play: true });
  return true;
}

// Returns true once every video has been tapped and they are locked together.
export async function tap() {
  if (!taps) return false;
  const video = taps.videos[taps.times.length];
  if (!(await sync.send(video))) {
    await cancelTapping();
    return false;
  }
  taps.times.push(video.status.time);
  await sync.send(video, { pause: true });

  const next = taps.videos[taps.times.length];
  if (next) {
    await sync.send(next, { play: true });
    return false;
  }
  const { videos, times } = taps;
  taps = null;
  videos.forEach((each, i) => { each.offset = times[i] - times[0]; });
  await sync.lockAt(times[0]);
  return true;
}

export async function cancelTapping() {
  if (!taps) return;
  const { videos } = taps;
  taps = null;
  await Promise.all(videos.map((video) => sync.send(video, { pause: true })));
}
