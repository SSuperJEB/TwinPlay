// VIDEOS THAT PLAY INSIDE TWINPLAY: files from this computer and direct video links.
// Websites can't go here: many refuse to be embedded, and TwinPlay can't control the rest.

const players = new Set();
let count = 0;

export const isVideoLink = (address) => /\.(mp4|m4v|webm|ogv|mov|mkv|mp3|m4a)$/i.test(new URL(address).pathname);

// Resolves with a video source once the browser confirms it can play the address.
export function createPlayer(address, { name, key, holder }) {
  const element = document.createElement('video');
  element.controls = true;
  element.preload = 'auto';
  element.dataset.twinplayId = `here-${++count}`;
  element.setAttribute('aria-label', name);
  const source = {
    kind: 'here', id: element.dataset.twinplayId, key, name,
    label: `${name.slice(0, 55)} · in TwinPlay`,
    element, duration: 0, assigned: false,
  };
  holder.append(element);

  return new Promise((resolve, reject) => {
    const fail = () => {
      players.delete(source);
      discard(source);
      reject(new Error('unplayable'));
    };
    const timer = setTimeout(fail, 20000);
    element.onerror = () => { clearTimeout(timer); fail(); };
    element.onloadedmetadata = () => {
      clearTimeout(timer);
      element.onerror = element.onloadedmetadata = null;
      source.duration = Number.isFinite(element.duration) ? element.duration : 0;
      players.add(source);
      resolve(source);
    };
    element.src = address;
  });
}

function discard({ element }) {
  const address = element.src;
  element.pause();
  element.removeAttribute('src');
  element.load();
  element.remove();
  if (address.startsWith('blob:')) URL.revokeObjectURL(address);
}

// Close players that were on a card and no longer are.
export function releasePlayers(inUse) {
  for (const source of players) {
    if (!source.assigned || inUse.includes(source)) continue;
    players.delete(source);
    discard(source);
  }
}
