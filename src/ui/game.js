// Popcorn Panic: a 45-second catch game drawn on a canvas. It never touches videos, sync or playback keys.
const byId = (id) => document.getElementById(id);
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const box = byId('game');
const canvas = byId('gameCanvas');
const context = canvas.getContext('2d');
const start = byId('gameStart');
const pauseButton = byId('gamePause');
const restartButton = byId('gameRestart');
const status = byId('gameStatus');

const W = 640;
const H = 360;
const RIM = H - 100;
const SHOW = 45;
const art = new Image();
art.src = '../../assets/icons/icon128.png';

let state = 'ready'; // ready, playing, paused, over
let score = 0;
let best = 0;
let lives = 3;
let combo = 0;
let time = 0;
let wait = 0;
let items = [];
let sparks = [];
let words = [];
let shake = 0;
let clock = 0;
let x = W / 2;
let target = W / 2;
let tilt = 0;
let ending = '';
let record = false;
let last = 0;
let frame = 0;

const between = (low, high) => low + Math.random() * (high - low);
const multiplier = () => Math.min(5, 1 + Math.floor(combo / 5));

function circle(cx, cy, r, color) {
  context.fillStyle = color;
  context.beginPath();
  context.arc(cx, cy, r, 0, Math.PI * 2);
  context.fill();
}

function box2(left, top, width, height, radius, color) {
  context.fillStyle = color;
  context.beginPath();
  context.roundRect(left, top, width, height, radius);
  context.fill();
}

function text(value, cx, cy, size, color, align = 'center') {
  context.font = `800 ${size}px "Segoe UI Variable Display", "Segoe UI", system-ui, sans-serif`;
  context.textAlign = align;
  context.textBaseline = 'middle';
  context.lineWidth = size / 5;
  context.lineJoin = 'round';
  context.strokeStyle = '#1b0f24';
  context.strokeText(value, cx, cy);
  context.fillStyle = color;
  context.fillText(value, cx, cy);
}

function kernel(cx, cy, r, color, shade) {
  circle(cx - r * 0.55, cy + r * 0.15, r * 0.62, shade);
  circle(cx + r * 0.55, cy + r * 0.2, r * 0.62, color);
  circle(cx, cy - r * 0.45, r * 0.68, color);
  circle(cx, cy + r * 0.25, r * 0.6, color);
  circle(cx, cy + r * 0.05, r * 0.18, '#e59a2e');
}

const drawItem = {
  corn: () => kernel(0, 0, 15, '#fff3d1', '#f1dca3'),
  gold: () => {
    circle(0, 0, 23, '#ffd54a33');
    kernel(0, 0, 16, '#ffd54a', '#e8a51d');
    text('★', 14, -14, 16, '#fff');
  },
  phone: () => {
    box2(-12, -21, 24, 42, 5, '#0d0d14');
    box2(-9, -16, 18, 30, 2, '#ff5268');
    text('!', 0, -1, 20, '#fff');
    context.strokeStyle = '#ff8c9b';
    context.lineWidth = 3;
    for (const side of [0, Math.PI]) {
      context.beginPath();
      context.arc(0, 0, 25 + Math.sin(clock * 20) * 2, side - 0.5, side + 0.5);
      context.stroke();
    }
  },
  ticket: () => {
    box2(-23, -14, 46, 28, 4, '#b9f55a');
    circle(-23, 0, 6, '#2a1736');
    circle(23, 0, 6, '#2a1736');
    text('+1', 0, 1, 17, '#fff');
  },
};

function scene() {
  const sky = context.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#191027');
  sky.addColorStop(1, '#3a1d45');
  context.fillStyle = sky;
  context.fillRect(0, 0, W, H);
  // The cinema screen, its glow, and the film strip that shows how much show is left.
  const glow = context.createRadialGradient(W / 2, 90, 20, W / 2, 90, 300);
  glow.addColorStop(0, '#b7c6ff40');
  glow.addColorStop(1, '#b7c6ff00');
  context.fillStyle = glow;
  context.fillRect(0, 0, W, H);
  box2(110, 46, W - 220, 150, 10, '#d9ddff14');
  box2(180, 22, 280, 10, 5, '#ffffff22');
  box2(180, 22, Math.max(10, 280 * Math.min(1, time / SHOW)), 10, 5, '#b9f55a');
  for (const side of [0, 1]) {
    context.save();
    if (side) context.transform(-1, 0, 0, 1, W, 0);
    for (let fold = 0; fold < 3; fold++) {
      box2(-14 + fold * 17, -20, 24, H - 20 - fold * 26, 12, ['#a12846', '#861f3b', '#6d1931'][fold]);
    }
    context.restore();
  }
  for (let seat = 0; seat < 9; seat++) box2(seat * 74 - 8, H - 24, 62, 60, 22, '#140a1c');
}

function catcher() {
  context.save();
  context.translate(x, H - 14);
  context.rotate(tilt);
  if (art.complete && art.naturalWidth) context.drawImage(art, -38, -70, 76, 76);
  const top = RIM - (H - 14);
  context.fillStyle = '#fff7ec';
  context.beginPath();
  context.moveTo(-36, top);
  context.lineTo(36, top);
  context.lineTo(27, top + 34);
  context.lineTo(-27, top + 34);
  context.fill();
  context.fillStyle = '#e83d55';
  for (const stripe of [-26, -3, 20]) context.fillRect(stripe, top, 8, 33);
  const pile = Math.min(9, Math.ceil(score / 6));
  for (let i = 0; i < pile; i++) kernel(-26 + (i % 5) * 13 + (i > 4 ? 6 : 0), top - (i > 4 ? 10 : 2), 8, '#fff3d1', '#f1dca3');
  box2(-39, top - 2, 78, 7, 3, '#ff6b7f');
  context.restore();
}

function draw() {
  context.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
  context.save();
  if (shake > 0) context.translate(between(-1, 1) * shake * 22, between(-1, 1) * shake * 14);
  scene();
  for (const item of items) {
    context.save();
    context.translate(item.x, item.y);
    context.rotate(item.angle);
    drawItem[item.type]();
    context.restore();
  }
  catcher();
  for (const spark of sparks) circle(spark.x, spark.y, 4 * spark.life, spark.color);
  for (const word of words) text(word.value, word.x, word.y, word.size, word.color);
  context.restore();

  if (state === 'ready') {
    text('POPCORN PANIC', W / 2, 98, 46, '#ffe27a');
    text('Catch the corn. Dodge the phones.', W / 2, 148, 22, '#fff');
    return;
  }
  text(String(score), 66, 34, 34, '#fff', 'left');
  for (let i = 0; i < 3; i++) text('♥', W - 134 + i * 30, 34, 30, i < lives ? '#ff6b7f' : '#ffffff26');
  if (multiplier() > 1) text(`×${multiplier()}`, x, RIM - 34, 22, '#b9f55a');
  if (state === 'paused') text('Intermission', W / 2, 140, 40, '#ffe27a');
  if (state === 'over') {
    box2(80, 50, W - 160, 162, 18, '#140a1ccc');
    text(ending, W / 2, 88, 34, '#ffe27a');
    text(`${score} points`, W / 2, 138, 42, '#fff');
    text(record ? '★ New best! ★' : `Best ${best}`, W / 2, 184, 22, record ? '#b9f55a' : '#d6cbe0');
  }
}

function burst(cx, cy, color, count = 10) {
  if (reduced.matches) return;
  for (let i = 0; i < count; i++) {
    sparks.push({ x: cx, y: cy, vx: between(-130, 130), vy: between(-220, -20), life: 1, color });
  }
}

function say(value, cx, cy, color, size = 24) {
  words.push({ value, x: Math.max(90, Math.min(W - 90, cx)), y: cy, color, size, life: 0.9 });
}

function spawn() {
  const heat = time / SHOW;
  const roll = Math.random();
  const type = roll < 0.16 + heat * 0.16 ? 'phone'
    : roll > 0.92 ? 'gold'
    : roll > 0.89 && lives < 3 ? 'ticket' : 'corn';
  items.push({
    type, x: between(80, W - 80), y: -24, angle: between(-0.3, 0.3), spin: between(-2, 2),
    speed: (150 + heat * 160) * between(0.85, 1.15) * (type === 'gold' ? 1.25 : 1),
  });
}

function collect(item) {
  if (item.type === 'phone') {
    lives--;
    combo = 0;
    shake = reduced.matches ? 0 : 0.45;
    say('SHHH!', item.x, RIM - 40, '#ff6b7f', 34);
    burst(item.x, RIM, '#ff5268', 18);
    return;
  }
  if (item.type === 'ticket') {
    lives = Math.min(3, lives + 1);
    say('Extra life!', item.x, RIM - 30, '#b9f55a');
    burst(item.x, RIM, '#b9f55a');
    return;
  }
  combo++;
  const points = (item.type === 'gold' ? 5 : 1) * multiplier();
  score += points;
  say(`+${points}`, item.x, RIM - 26, item.type === 'gold' ? '#ffd54a' : '#fff');
  if (combo % 5 === 0 && combo <= 20) say(`${combo} in a row!`, W / 2, 110, '#b9f55a', 30);
  burst(item.x, RIM, item.type === 'gold' ? '#ffd54a' : '#fff3d1', item.type === 'gold' ? 20 : 8);
}

function update(dt) {
  clock += dt;
  const before = x;
  x += (target - x) * Math.min(1, dt * 18);
  tilt = reduced.matches ? 0 : Math.max(-0.3, Math.min(0.3, (x - before) * 0.025));
  shake = Math.max(0, shake - dt);
  for (const spark of sparks) {
    spark.x += spark.vx * dt;
    spark.y += spark.vy * dt;
    spark.vy += 520 * dt;
    spark.life -= dt * 1.6;
  }
  sparks = sparks.filter((spark) => spark.life > 0);
  for (const word of words) {
    word.y -= 34 * dt;
    word.life -= dt;
  }
  words = words.filter((word) => word.life > 0);
  if (state !== 'playing') return;

  time += dt;
  wait -= dt;
  if (wait <= 0 && time < SHOW - 1) {
    spawn();
    wait = 0.75 - 0.4 * (time / SHOW);
  }
  items = items.filter((item) => {
    const was = item.y;
    item.y += item.speed * dt * (reduced.matches ? 0.75 : 1);
    item.angle += item.spin * dt * (item.type === 'phone' ? 0.25 : 1);
    const reach = item.type === 'phone' ? 40 : 48;
    if (was < RIM && item.y >= RIM && Math.abs(item.x - x) < reach) {
      collect(item);
      return false;
    }
    if (item.y < H + 30) return true;
    if (item.type === 'corn' || item.type === 'gold') combo = 0;
    return false;
  });
  if (lives <= 0) finish('Shushed out!');
  else if (time >= SHOW) {
    score += lives * 10;
    finish('The credits roll!');
  }
}

function tick(now) {
  const dt = Math.min(0.05, (now - (last || now)) / 1000);
  last = now;
  update(dt);
  draw();
  const busy = state === 'playing' || (state === 'over' && (sparks.length || words.length || shake));
  frame = busy ? requestAnimationFrame(tick) : 0;
}

function run() {
  cancelAnimationFrame(frame);
  last = 0;
  frame = requestAnimationFrame(tick);
}

function controls() {
  start.hidden = state === 'playing';
  start.textContent = { ready: 'Start the show', paused: 'Resume', over: 'Play again' }[state] ?? '';
  pauseButton.hidden = state !== 'playing';
  restartButton.hidden = state === 'ready' || state === 'over';
  canvas.classList.toggle('playing', state === 'playing');
  byId('gameBest').textContent = best;
}

function newGame() {
  state = 'playing';
  score = combo = time = shake = 0;
  lives = 3;
  wait = 0.3;
  items = [];
  sparks = [];
  words = [];
  record = false;
  x = target = W / 2;
  status.textContent = 'Show started.';
  controls();
  canvas.scrollIntoView({ block: 'center' }); // clear of the sticky transport bar
  run();
}

function pause() {
  if (state !== 'playing') return;
  state = 'paused';
  cancelAnimationFrame(frame);
  frame = 0;
  controls();
  draw();
}

function finish(title) {
  state = 'over';
  ending = title;
  items = [];
  record = score > best;
  if (record) {
    best = score;
    chrome.storage.local.set({ popcornBest: best })
      .catch(() => { status.textContent = 'Couldn’t save your best score.'; });
    for (let i = 0; i < 5; i++) burst(between(120, W - 120), between(80, 200), ['#ffe27a', '#b9f55a', '#ff6b7f'][i % 3], 14);
    document.dispatchEvent(new CustomEvent('mascot-cheer', { detail: 'New high score!' }));
  }
  status.textContent = `${title} ${score} points.${record ? ' New best.' : ''}`;
  controls();
}

function resize() {
  const ratio = Math.min(devicePixelRatio || 1, 2);
  const width = Math.round(canvas.clientWidth * ratio);
  if (!width) return;
  canvas.width = width;
  canvas.height = Math.round(width * H / W);
  draw();
}

function aim(event) {
  const rect = canvas.getBoundingClientRect();
  target = Math.max(60, Math.min(W - 60, (event.clientX - rect.left) / rect.width * W));
}

canvas.addEventListener('pointermove', aim);
canvas.addEventListener('pointerdown', (event) => {
  aim(event);
  canvas.setPointerCapture(event.pointerId);
});
start.addEventListener('click', () => {
  if (state !== 'paused') return newGame();
  state = 'playing';
  controls();
  run();
});
pauseButton.addEventListener('click', pause);
restartButton.addEventListener('click', newGame);
box.addEventListener('toggle', () => (box.open ? resize() : pause()));
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
new IntersectionObserver(([entry]) => { if (!entry.isIntersecting) pause(); }).observe(canvas);
new ResizeObserver(resize).observe(canvas);
art.addEventListener('load', resize);
controls();
chrome.storage.local.get('popcornBest').then(({ popcornBest }) => {
  if (Number.isInteger(popcornBest) && popcornBest > best) best = popcornBest;
  controls();
  resize();
}).catch(() => { status.textContent = 'Couldn’t load your best score.'; });
