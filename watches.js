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
  const watch = { id, name: old?.name ?? defaultName, position, videos, bookmarks: old?.bookmarks ?? [], preset: old?.preset ?? null };
  let recent = 0;
  await store([watch, ...watches.filter((other) => other.id !== id)]
    .filter((item) => item.preset || ++recent <= MOST));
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

export async function addBookmark(id, bookmark) {
  const watches = await listWatches();
  const watch = watches.find((item) => item.id === id);
  if (!watch) throw new Error('This watch is no longer saved.');
  if ((watch.bookmarks ?? []).length >= 50) throw new Error('This watch already has 50 bookmarks.');
  watch.bookmarks = [...(watch.bookmarks ?? []), bookmark];
  await store(watches);
}

export async function deleteBookmark(id, bookmarkId) {
  const watches = await listWatches();
  const watch = watches.find((item) => item.id === id);
  if (!watch) throw new Error('This watch is no longer saved.');
  watch.bookmarks = (watch.bookmarks ?? []).filter((bookmark) => bookmark.id !== bookmarkId);
  await store(watches);
}

export async function savePreset(id, offsets) {
  const watches = await listWatches();
  const watch = watches.find((item) => item.id === id);
  if (!watch) throw new Error('This watch is no longer saved.');
  if (!watch.preset && watches.filter((item) => item.preset).length >= 20) {
    throw new Error('Delete a preset before saving more than 20.');
  }
  watch.preset = { offsets };
  await store(watches);
}

export async function deletePreset(id) {
  const watches = await listWatches();
  const watch = watches.find((item) => item.id === id);
  if (!watch) throw new Error('This watch is no longer saved.');
  watch.preset = null;
  let recent = 0;
  await store([watch, ...watches.filter((item) => item.id !== id)]
    .filter((item) => item.preset || ++recent <= MOST));
}
