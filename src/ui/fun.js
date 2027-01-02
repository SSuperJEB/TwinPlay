// The draggable header mascot. It never touches videos or sync.
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const mascot = document.getElementById('mascot');
const bubble = document.getElementById('mascotBubble');
const header = mascot.parentElement;

let x = 0;
let y = 0;
let vx = 0;
let vy = 0;
let tilt = 0;
let squash = 0;
let grab = null;
let dragged = false;
let frame = 0;
let last = 0;
let quiet = 0;

function say(words) {
  clearTimeout(quiet);
  bubble.textContent = words;
  quiet = setTimeout(() => { bubble.textContent = ''; }, 1600);
}

function cheer(words) {
  if (words) say(words);
  mascot.classList.remove('cheer');
  void mascot.offsetWidth; // restarts the hop if one is already running
  mascot.classList.add('cheer');
}

// How far the mascot can travel from its resting spot without leaving the header.
function bounds() {
  const home = mascot.getBoundingClientRect();
  const area = header.getBoundingClientRect();
  const left = home.left - x;
  const top = home.top - y;
  return {
    minX: Math.min(0, area.left - left), maxX: Math.max(0, area.right - left - home.width),
    minY: Math.min(0, area.top - top), maxY: Math.max(0, area.bottom - top - home.height),
  };
}

function paint() {
  mascot.style.translate = `${x}px ${y}px`;
  mascot.style.rotate = `${tilt}deg`;
  mascot.style.scale = `${1 + squash} ${1 - squash}`;
}

function rest() {
  cancelAnimationFrame(frame);
  frame = x = y = vx = vy = tilt = squash = 0;
  mascot.style.translate = mascot.style.rotate = mascot.style.scale = '';
  mascot.classList.remove('loose');
}

// A damped spring pulls it home, bouncing off the header edges on the way.
function fly(now) {
  const dt = Math.min(0.032, (now - (last || now)) / 1000);
  last = now;
  const edge = bounds();
  if (!grab) {
    vx += (-150 * x - 9 * vx) * dt;
    vy += (-150 * y - 9 * vy) * dt;
    x += vx * dt;
    y += vy * dt;
    if (x < edge.minX || x > edge.maxX) {
      x = Math.max(edge.minX, Math.min(edge.maxX, x));
      if (Math.abs(vx) > 150) squash = -0.22;
      vx *= -0.6;
    }
    if (y < edge.minY || y > edge.maxY) {
      y = Math.max(edge.minY, Math.min(edge.maxY, y));
      if (Math.abs(vy) > 150) squash = 0.22;
      vy *= -0.6;
    }
  }
  const lean = Math.max(-28, Math.min(28, vx / 30));
  tilt += (lean - tilt) * Math.min(1, dt * 12);
  squash += -squash * Math.min(1, dt * 9);
  if (grab) vx *= Math.max(0, 1 - dt * 10); // a held-still mascot straightens up
  paint();
  if (!grab && Math.hypot(x, y) < 0.5 && Math.hypot(vx, vy) < 8 && Math.abs(tilt) < 0.5) return rest();
  frame = requestAnimationFrame(fly);
}

mascot.addEventListener('pointerdown', (event) => {
  if (event.button !== 0 || grab) return;
  mascot.setPointerCapture(event.pointerId);
  grab = { id: event.pointerId, px: event.clientX, py: event.clientY, x, y, at: event.timeStamp };
  dragged = false;
  vx = vy = 0;
});

mascot.addEventListener('pointermove', (event) => {
  if (!grab || event.pointerId !== grab.id) return;
  const dx = event.clientX - grab.px;
  const dy = event.clientY - grab.py;
  if (!dragged && Math.hypot(dx, dy) < 5) return;
  if (!dragged) {
    dragged = true;
    mascot.classList.add('loose');
    say('Wheee!');
  }
  const edge = bounds();
  const nextX = Math.max(edge.minX, Math.min(edge.maxX, grab.x + dx));
  const nextY = Math.max(edge.minY, Math.min(edge.maxY, grab.y + dy));
  const seconds = Math.max(8, event.timeStamp - grab.at) / 1000;
  grab.at = event.timeStamp;
  if (!reduced.matches) {
    vx = (nextX - x) / seconds;
    vy = (nextY - y) / seconds;
  }
  x = nextX;
  y = nextY;
  if (reduced.matches) paint();
  else if (!frame) {
    last = 0;
    frame = requestAnimationFrame(fly);
  }
});

function release(event) {
  if (!grab || event.pointerId !== grab.id) return;
  // A pause before letting go means no throw.
  if (event.timeStamp - grab.at > 80) vx = vy = 0;
  grab = null;
  if (!dragged) return;
  if (reduced.matches) return rest();
  vx = Math.max(-1800, Math.min(1800, vx));
  vy = Math.max(-900, Math.min(900, vy));
  if (!frame) {
    last = 0;
    frame = requestAnimationFrame(fly);
  }
}
mascot.addEventListener('pointerup', release);
mascot.addEventListener('pointercancel', release);
mascot.addEventListener('lostpointercapture', release);

const hellos = ['Hi!', 'Drag me!', 'Movie time?', 'Got snacks?', 'Boing!'];
let hello = 0;
mascot.addEventListener('click', (event) => {
  if (dragged && event.detail !== 0) return;
  cheer(hellos[hello++ % hellos.length]);
});
mascot.addEventListener('animationend', (event) => {
  if (event.animationName === 'mascot-cheer') mascot.classList.remove('cheer');
});
document.addEventListener('mascot-cheer', (event) => cheer(event.detail));
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    grab = null;
    rest();
  }
});

// It reacts when playback starts or stops and when sync locks or unlocks.
for (const [id, isOn, onWords, offWords] of [
  ['toggle', (button) => button.classList.contains('playing'), 'Rolling!', 'Paused.'],
  ['lock', (button) => !button.classList.contains('primary'), 'Locked in!', 'Unlocked.'],
]) {
  const button = document.getElementById(id);
  let was = isOn(button);
  new MutationObserver(() => {
    const on = isOn(button);
    if (on === was) return;
    was = on;
    if (on) cheer(onWords);
    else say(offWords);
  }).observe(button, { attributeFilter: ['class'] });
}

const egg = document.getElementById('egg');
const eggToggle = document.getElementById('twins');
const eggDancer = document.getElementById('eggDancer');
const eggCup = egg.querySelector('.egg-cup');
const eggCupLabel = eggCup.querySelector('small');
const eggImage = eggDancer.querySelector('img');
const eggMascot = eggImage.src;
const eggVideo = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';
const eggGif = 'https://media1.tenor.com/m/JKqs7cUyi9gAAAAC/rick-astley-dance.gif';
const eggPrizes = [['🏆', 'Oscar'], ['🏆', 'Emmy'], ['🍿', 'Bucket of Popcorn']];
const eggXTime = 3.6;
const eggYTime = 6;
egg.style.setProperty('--egg-x-time', `${eggXTime}s`);
egg.style.setProperty('--egg-y-time', `${eggYTime}s`);
eggImage.onerror = () => { if (eggImage.src === eggGif) eggImage.src = eggMascot; };
let openingEgg = false;
let eggWindow;
let eggTab;

// Pictures the viewer adds for Rick to knock over. Shrunk and kept only in this browser.
const eggTargetFiles = document.getElementById('eggTargetFiles');
const eggTargetsClear = document.getElementById('eggTargetsClear');
let localTargets = [];
let savedTargets = [];
let eggTargets = [];

function showEggTargets() {
  eggTargets = [...localTargets, ...savedTargets];
  eggTargetsClear.hidden = savedTargets.length === 0;
  if (!egg.hidden && !reduced.matches) placeEggCup(1);
}

chrome.storage.local.get('eggTargets').then(async ({ eggTargets: saved }) => {
  savedTargets = Array.isArray(saved) ? saved : [];
  // Pictures in assets/local-targets (listed in its index.json) join in. That folder is git-ignored.
  try {
    const names = await (await fetch('../../assets/local-targets/index.json')).json();
    localTargets = names.map((name) => `../../assets/local-targets/${name}`);
  } catch {}
  showEggTargets();
});

async function shrink(file) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 240 / Math.max(bitmap.width, bitmap.height));
  const canvas = new OffscreenCanvas(Math.round(bitmap.width * scale), Math.round(bitmap.height * scale));
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await canvas.convertToBlob({ type: 'image/webp', quality: 0.85 });
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.readAsDataURL(blob);
  });
}

let eggAdding = Promise.resolve();

function addEggTargets(files) {
  const images = [...files].filter((file) => /^image\/(png|jpeg|webp)$/.test(file.type));
  if (!images.length) return;
  // One at a time, so a quick paste then drop doesn't lose either picture.
  eggAdding = eggAdding.then(async () => {
    try {
      savedTargets = [...savedTargets, ...await Promise.all(images.map(shrink))].slice(-12);
      await chrome.storage.local.set({ eggTargets: savedTargets });
    } catch {
      document.getElementById('message').textContent = 'That picture could not be used. Try PNG, JPEG or WebP.';
    }
    showEggTargets();
  });
}

eggTargetFiles.onchange = () => {
  const files = [...eggTargetFiles.files];
  eggTargetFiles.value = '';
  addEggTargets(files);
};

// While Rick is out, paste a screenshot or drop a picture to add it.
window.addEventListener('paste', (event) => {
  if (egg.hidden) return;
  event.preventDefault();
  addEggTargets(event.clipboardData.files);
});
window.addEventListener('dragover', (event) => { if (!egg.hidden) event.preventDefault(); });
window.addEventListener('drop', (event) => {
  if (egg.hidden) return;
  event.preventDefault();
  addEggTargets(event.dataTransfer.files);
});

eggTargetsClear.onclick = async () => {
  savedTargets = [];
  await chrome.storage.local.remove('eggTargets');
  showEggTargets();
};

function placeEggCup(bounce) {
  // Mirror the alternating Y animation to find Rick's height at the next side-wall bounce.
  const phase = (bounce * eggXTime / eggYTime) % 2;
  eggCup.style.setProperty('--cup-depth', 1 - Math.abs(phase - 1));
  eggCup.classList.toggle('egg-cup-left', bounce % 2 === 0);
  if (eggTargets.length) {
    const picture = new Image();
    picture.alt = '';
    picture.src = eggTargets[(bounce - 1) % eggTargets.length];
    eggCup.replaceChildren(picture);
  } else {
    const [icon, name] = eggPrizes[(bounce - 1) % eggPrizes.length];
    eggCupLabel.textContent = name;
    eggCup.replaceChildren(icon, eggCupLabel);
  }
}

eggDancer.addEventListener('animationiteration', (event) => {
  if (event.animationName !== 'egg-x' || egg.hidden || reduced.matches) return;
  const hit = eggCup.cloneNode(true);
  hit.classList.add('egg-cup-hit');
  hit.addEventListener('animationend', () => hit.remove(), { once: true });
  eggCup.before(hit);
  placeEggCup(Math.round(event.elapsedTime / eggXTime) + 1);
});

function showEgg(visible) {
  if (!visible && egg.contains(document.activeElement)) eggToggle.focus();
  egg.querySelector('.egg-cup-hit')?.remove();
  if (visible && !reduced.matches) placeEggCup(1);
  egg.hidden = !visible;
  eggToggle.setAttribute('aria-expanded', String(visible));
  eggImage.src = visible && !reduced.matches ? eggGif : eggMascot;
}

reduced.addEventListener('change', () => { if (!egg.hidden) showEgg(true); });

async function openEgg() {
  showEgg(false);
  openingEgg = true;
  const width = 640;
  const height = 480;
  try {
    const opened = await chrome.windows.create({
      url: eggVideo, type: 'popup', width, height,
      left: Math.max(0, Math.round(screenX + (outerWidth - width) / 2)),
      top: Math.max(0, Math.round(screenY + (outerHeight - height) / 2)),
    });
    eggWindow = opened.id;
    eggTab = opened.tabs?.[0]?.id;
  } catch (error) {
    document.getElementById('message').textContent = `Couldn't open the surprise: ${error.message}`;
  } finally {
    openingEgg = false;
  }
}

eggDancer.onclick = openEgg;
document.getElementById('eggExit').onclick = () => showEgg(false);
eggToggle.onclick = async () => {
  if (openingEgg) return;
  if (eggWindow !== undefined) {
    try {
      await chrome.windows.update(eggWindow, { focused: true });
    } catch (error) {
      console.warn('Could not focus the surprise window:', error);
    }
  } else {
    showEgg(egg.hidden);
  }
};

async function closeEgg() {
  if (eggWindow === undefined) return;
  try {
    await chrome.windows.remove(eggWindow);
  } catch (error) {
    console.warn('Could not close the surprise window:', error);
  }
}

window.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape' || (egg.hidden && eggWindow === undefined)) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  showEgg(false);
  void closeEgg();
}, true);

chrome.tabs.onUpdated.addListener(async (tabId, change, tab) => {
  if (tabId !== eggTab || change.status !== 'loading' || !tab.url?.startsWith(eggVideo)) return;
  try {
    await chrome.scripting.executeScript({
      target: { tabId },
      injectImmediately: true,
      func: () => {
        if (window.twinplaySurprise) return;
        window.twinplaySurprise = true;
        // Hold YouTube's autoplay until the viewer presses play themselves.
        let chosen = false;
        const choose = () => { chosen = true; };
        window.addEventListener('pointerdown', choose, true);
        window.addEventListener('keydown', (event) => { if (event.key !== 'Escape') choose(); }, true);
        document.addEventListener('play', (event) => { if (!chosen) event.target.pause(); }, true);
        window.addEventListener('keydown', (event) => {
          if (event.key !== 'Escape' || document.fullscreenElement) return;
          event.preventDefault();
          chrome.runtime.sendMessage({ closeSurprise: true }).catch(console.warn);
        }, true);
      },
    });
  } catch (error) {
    console.warn('Could not enable Escape in the surprise video:', error);
  }
});

chrome.runtime.onMessage.addListener((message, sender) => {
  if (message.closeSurprise && eggTab !== undefined && sender.tab?.id === eggTab) void closeEgg();
});

chrome.windows.onRemoved.addListener((id) => {
  if (id !== eggWindow) return;
  eggWindow = undefined;
  eggTab = undefined;
});
