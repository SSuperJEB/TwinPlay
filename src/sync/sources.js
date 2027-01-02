// WHERE VIDEOS CAN LIVE
//
// There are four kinds: a browser 'tab', a player inside TwinPlay ('here'),
// 'vlc', and any other Windows 'app'.
// Each one can be found, and each one understands the same commands:
//     { play, pause, seek: seconds, speed: 1.0, volume: 0 to 1 }
// and answers with the same status:
//     { time, duration, paused, ready, seekable, speed, volume }

import { scanVideos, driveVideo, installFrameRelay, locateInTab } from '../extension/page.js';

const HELPER_ADDRESS = 'http://localhost:47800';
const VLC_ADDRESS = 'http://127.0.0.1:8080/requests/status.json';

export const settings = { vlcPassword: '', helper: false };

// How precise each kind is. Times are in seconds except reactionTime (milliseconds).
export const TIMING = {
  here: { adjustSpeedIfOffBy: 0.1, seekIfOffBy: 0.8, reactionTime: 800 },
  tab: { adjustSpeedIfOffBy: 0.12, seekIfOffBy: 1, reactionTime: 1200 },
  vlc: { adjustSpeedIfOffBy: 0.4, seekIfOffBy: 1.5, reactionTime: 1500 },
  app: { adjustSpeedIfOffBy: Infinity, seekIfOffBy: 2.5, reactionTime: 2500 },
};

// A sleeping or stuck tab may never answer, so never wait forever.
function withTimeLimit(promise, milliseconds) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error('timed out')), milliseconds)),
  ]);
}

const longestFirst = (a, b) => b.duration - a.duration || b.area - a.area;

export async function findVideosInTab(tab) {
  if (tab.discarded || tab.frozen) return []; // asleep: nothing is playing there
  try {
    const frames = await withTimeLimit(chrome.scripting.executeScript({
      target: { tabId: tab.id, allFrames: true },
      world: 'MAIN',
      injectImmediately: true, // don't wait for pages that never finish loading
      func: scanVideos,
    }), 3000);
    return frames.flatMap((f) => (f.result ?? []).map((v) => ({
      ...v,
      kind: 'tab',
      tabId: tab.id,
      frameId: f.frameId,
      key: tab.url,
      label: `${tab.title.slice(0, 55)} · ${v.host}`,
    }))).sort(longestFirst);
  } catch {
    return [];
  }
}

export async function findTabVideos() {
  const tabs = await chrome.tabs.query({ url: ['http://*/*', 'https://*/*', 'file:///*'] });
  const lists = await Promise.all(tabs.map(findVideosInTab));
  return lists.flat().sort(longestFirst);
}

export function countFoundVideos(sources) {
  return new Set(sources.map((source) => source.kind === 'tab'
    ? `tab:${source.tabId}`
    : `${source.kind}:${source.id}`)).size;
}

// ---------- Other Windows apps (through helper.ps1) ----------

async function askHelper(path, body) {
  const response = await fetch(HELPER_ADDRESS + path, {
    method: body ? 'POST' : 'GET',
    headers: { 'X-TwinPlay': '1' },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(3000),
  });
  if (!response.ok) throw new Error(`helper ${response.status}`);
  return response.json();
}

// ---------- VLC (through its built-in web interface) ----------

async function askVlc(query = '') {
  const response = await fetch(VLC_ADDRESS + query, {
    headers: { Authorization: `Basic ${btoa(`:${settings.vlcPassword}`)}` },
    signal: AbortSignal.timeout(2000),
  });
  if (!response.ok) throw new Error(`VLC ${response.status}`);
  return response.json();
}

async function controlVlc(command) {
  if (command.volume !== undefined) await askVlc(`?command=volume&val=${Math.round(command.volume * 256)}`);
  if (command.speed !== undefined) await askVlc(`?command=rate&val=${command.speed}`);
  let vlc = await askVlc();
  if (command.seek !== undefined && vlc.length) {
    // Seeking by percentage is more precise than VLC's whole seconds.
    const percent = (command.seek / vlc.length * 100).toFixed(4);
    vlc = await askVlc(`?command=seek&val=${percent}%25`);
  }
  if (command.pause) vlc = await askVlc('?command=pl_forcepause');
  if (command.play) {
    vlc = await askVlc(vlc.state === 'stopped' ? '?command=pl_play' : '?command=pl_forceresume');
  }
  return {
    time: vlc.position * vlc.length,
    duration: vlc.length,
    seekable: vlc.length > 0,
    paused: vlc.state !== 'playing',
    ready: true,
    speed: vlc.rate,
    volume: Math.min(vlc.volume / 256, 1),
  };
}

export async function findOtherVideos() {
  const [apps, vlc] = await Promise.all([
    settings.helper ? askHelper('/sessions').catch(() => null) : null, // null: not running
    askVlc().catch(() => null),               // null: VLC isn't set up or open
  ]);
  const videos = (apps ?? []).map((app) => ({
    kind: 'app',
    id: app.id,
    key: app.id,
    duration: app.duration,
    label: `App: ${app.app} · ${app.title || 'untitled'}`,
  }));
  if (vlc) videos.unshift({ kind: 'vlc', id: 'vlc', key: 'vlc', duration: vlc.length, label: 'VLC player' });
  return { videos, helperRunning: apps !== null };
}

// ---------- One entry point for all three kinds ----------

// Carries out the command and returns the new status, or null if the video has gone away.
export async function readOrControl(source, command) {
  try {
    // The player is in this page, so the same function runs without injecting it.
    if (source.kind === 'here') return await driveVideo(source.id, command);
    if (source.kind === 'vlc') return await controlVlc(command);
    if (source.kind === 'app') {
      const status = await askHelper('/drive', { ...command, id: source.id });
      return status && { ...status, ready: true, speed: 1 };
    }
    const [injection] = await withTimeLimit(chrome.scripting.executeScript({
      target: { tabId: source.tabId, frameIds: [source.frameId] },
      world: 'MAIN',
      injectImmediately: true,
      func: driveVideo,
      args: [source.id, command],
    }), 3000);
    const status = injection?.result ?? null;
    if (status && source.frameId !== 0 && source.showCrop) {
      try {
        await chrome.scripting.executeScript({ target: { tabId: source.tabId, allFrames: true }, func: installFrameRelay });
        const [located] = await withTimeLimit(chrome.scripting.executeScript({
          target: { tabId: source.tabId, frameIds: [source.frameId] }, func: locateInTab, args: [source.id],
        }), 1500);
        status.box = located?.result ?? null;
      } catch {
        status.box = null;
      }
    }
    return status;
  } catch {
    return null;
  }
}
