// SAVED WATCHES: remembers which videos you lined up, how, and where you stopped.
//
// A watch looks like:
//   { id, name, position, videos: [{ kind, key, offset, volume }] }
// `key` is the page address for browser videos.

const MOST = 8;

export async function listWatches() {
  const { watches } = await chrome.storage.local.get('watches');
  return watches ?? [];
}

const store = (watches) => chrome.storage.local.set({ watches });

// Adds or updates the watch for these videos, newest first.
export async function rememberWatch(videos, position, defaultName) {
  const id = videos.map((video) => video.key).join(' | '); // panel.js builds the same id
  const watches = await listWatches();
  const old = watches.find((watch) => watch.id === id);
  const watch = { id, name: old?.name ?? defaultName, position, videos };
  await store([watch, ...watches.filter((other) => other.id !== id)].slice(0, MOST));
  return !old; // true if this is a new entry
}

export async function renameWatch(id, name) {
  const watches = await listWatches();
  await store(watches.map((watch) => (watch.id === id ? { ...watch, name } : watch)));
}

export const clearWatches = () => store([]);

export async function deleteWatch(id) {
  await store((await listWatches()).filter((watch) => watch.id !== id));
}
