// The header mascot and the mini game. Neither one touches videos or sync.
const byId = (id) => document.getElementById(id);
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

const mascot = byId('mascot');
function cheer() {
  mascot.classList.remove('cheer');
  void mascot.offsetWidth; // restarts the hop if one is already running
  mascot.classList.add('cheer');
}
mascot.addEventListener('click', cheer);
mascot.addEventListener('animationend', (event) => {
  if (event.animationName === 'mascot-cheer') mascot.classList.remove('cheer');
});

// The mascot perks up when playback starts and when sync locks.
for (const [id, isOn] of [
  ['toggle', (button) => button.classList.contains('playing')],
  ['lock', (button) => !button.classList.contains('primary')],
]) {
  const button = byId(id);
  let was = isOn(button);
  new MutationObserver(() => {
    const on = isOn(button);
    if (on && !was) cheer();
    was = on;
  }).observe(button, { attributeFilter: ['class'] });
}

const game = byId('game');
const bar = byId('gameBar');
const marker = byId('gameMarker');
const hit = byId('gameHit');
const result = byId('gameResult');
let streak = 0;
let best = 0;
let phase = 0;
let position = 0;
let last = 0;
let frame = 0;
let tappedAt = 0;

function showScore() {
  byId('gameStreak').textContent = streak;
  byId('gameBest').textContent = best;
}

function step(now) {
  // Each hit in a row speeds the marker up; reduced motion keeps it slow.
  const sweep = reduced.matches ? 2200 : Math.max(700, 1500 - streak * 70);
  phase = (phase + Math.min(now - (last || now), 100) / sweep) % 2;
  last = now;
  position = phase < 1 ? phase : 2 - phase;
  marker.style.left = `${position * 100}%`;
  frame = requestAnimationFrame(step);
}

function run() {
  cancelAnimationFrame(frame);
  last = 0;
  frame = game.open && !document.hidden ? requestAnimationFrame(step) : 0;
}

function tap() {
  const now = performance.now();
  if (!game.open || now - tappedAt < 300) return;
  tappedAt = now;
  const good = Math.abs(position - 0.5) <= 0.08;
  streak = good ? streak + 1 : 0;
  result.textContent = !good ? 'Missed. Go again!' : streak > 4 ? 'On fire!' : 'Nice!';
  if (streak > best) {
    best = streak;
    chrome.storage.local.set({ gameBest: best })
      .catch(() => { result.textContent = 'Couldn’t save your best score.'; });
  }
  showScore();
  bar.classList.remove('pop', 'miss');
  void bar.offsetWidth;
  bar.classList.add(good ? 'pop' : 'miss');
  if (good) cheer();
}

// Pointer presses count the instant they land; click covers keyboard activation.
hit.addEventListener('pointerdown', (event) => { if (event.button === 0) tap(); });
hit.addEventListener('click', (event) => { if (event.detail === 0) tap(); });
game.addEventListener('toggle', run);
document.addEventListener('visibilitychange', run);
chrome.storage.local.get('gameBest').then(({ gameBest }) => {
  if (Number.isInteger(gameBest) && gameBest > best) best = gameBest;
  showScore();
}).catch(() => { result.textContent = 'Couldn’t load your best score.'; });
