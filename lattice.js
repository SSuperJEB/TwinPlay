// Decorative background only: the canvas never receives pointer events.
const byId = (id) => document.getElementById(id);
const canvas = byId('backgroundLattice');
const enabledControl = byId('latticeEnabled');
const playControl = byId('backgroundPlay');
const message = byId('latticeMessage');
const controls = {
  pattern: byId('backgroundPattern'),
  hue: byId('backgroundHue'),
  size: byId('backgroundSize'),
  spin: byId('backgroundSpin'),
  opacity: byId('backgroundOpacity'),
};
const fileControl = byId('backgroundFile');
const removeControl = byId('backgroundRemove');
const pictureTypes = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
const maxPictureBytes = 5 * 1024 * 1024;
let picture = null;
let pictureRequest = 0;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const settings = { pattern: 'lattice', hue: 220, size: 72, spin: 15, opacity: 20, playing: true };
const pointer = { x: 0, y: 0, strength: 0 };
const target = { x: 0, y: 0, strength: 0 };
let enabled = false;
let enabledChosen = false;
let settingsChosen = false;
let context = null;
let frame = 0;
let last = 0;
let time = 0;
let sprite = null;
let spriteKey = '';
let saving = Promise.resolve();

// Simple original shapes, drawn inside a box from -50 to 50.
const motifs = {
  skulls(art) {
    art.beginPath();
    art.arc(0, -10, 30, 0, Math.PI * 2);
    art.rect(-17, 10, 34, 24);
    art.fill();
    art.globalCompositeOperation = 'destination-out';
    art.beginPath();
    art.arc(-12, -8, 9, 0, Math.PI * 2);
    art.arc(12, -8, 9, 0, Math.PI * 2);
    art.moveTo(0, 2);
    art.lineTo(5, 11);
    art.lineTo(-5, 11);
    art.fill();
    art.fillRect(-8, 22, 3, 14);
    art.fillRect(5, 22, 3, 14);
  },
  ducks(art) {
    art.beginPath();
    art.ellipse(-4, 13, 30, 19, 0, 0, Math.PI * 2);
    art.fill();
    art.beginPath();
    art.arc(14, -14, 16, 0, Math.PI * 2);
    art.fill();
    art.beginPath();
    art.moveTo(27, -18);
    art.lineTo(45, -11);
    art.lineTo(27, -6);
    art.moveTo(-26, 2);
    art.lineTo(-44, -8);
    art.lineTo(-32, 16);
    art.fill();
    art.globalCompositeOperation = 'destination-out';
    art.beginPath();
    art.arc(18, -18, 3.5, 0, Math.PI * 2);
    art.fill();
  },
  money(art) {
    art.lineWidth = 5;
    art.strokeRect(-42, -24, 84, 48);
    art.beginPath();
    art.arc(0, 0, 15, 0, Math.PI * 2);
    art.stroke();
    art.font = 'bold 24px sans-serif';
    art.textAlign = 'center';
    art.textBaseline = 'middle';
    art.fillText('$', 0, 1);
    art.fillRect(-33, -3, 7, 7);
    art.fillRect(26, -3, 7, 7);
  },
  dinosaurs(art) {
    art.beginPath();
    art.ellipse(-2, 10, 25, 17, 0, 0, Math.PI * 2);
    art.ellipse(31, -30, 13, 8, 0, 0, Math.PI * 2);
    art.fill();
    art.beginPath();
    art.moveTo(8, 2);
    art.lineTo(22, -34);
    art.lineTo(33, -29);
    art.lineTo(22, 10);
    art.moveTo(-18, 0);
    art.quadraticCurveTo(-36, 2, -48, 26);
    art.quadraticCurveTo(-32, 18, -18, 22);
    art.fill();
    art.fillRect(-17, 20, 9, 22);
    art.fillRect(7, 20, 9, 22);
  },
};

const moving = () => settings.playing && !reduced.matches && settings.pattern !== 'custom';

function schedule() {
  if (enabled && context && !frame && !document.hidden) frame = requestAnimationFrame(render);
}

function warp(x, y, reach) {
  const dx = pointer.x - x;
  const dy = pointer.y - y;
  const pull = Math.exp(-(dx * dx + dy * dy) / (2 * reach * reach)) * pointer.strength;
  return [x + dx * pull * 0.45, y + dy * pull * 0.45, pull];
}

function drawLattice(width, height, color) {
  const cell = settings.size;
  const row = cell * 0.866;
  const points = [];
  for (let j = -1; j <= height / row + 1; j++) {
    const line = [];
    for (let i = -2; i <= width / cell + 1; i++) {
      const x = i * cell + (j & 1 ? cell / 2 : 0);
      const y = j * row;
      const phase = time * (0.6 + settings.spin / 40) + x * 0.021 + y * 0.017;
      line.push(warp(x + Math.cos(phase) * cell * 0.12, y + Math.sin(phase) * cell * 0.12, cell * 1.6));
    }
    points.push(line);
  }
  context.beginPath();
  const edge = (from, to) => {
    if (!from || !to) return;
    context.moveTo(from[0], from[1]);
    context.lineTo(to[0], to[1]);
  };
  // Rows alternate by half a cell, so the two lower neighbours depend on the row.
  points.forEach((line, index) => {
    const shifted = (index - 1) & 1;
    line.forEach((point, i) => {
      edge(point, line[i + 1]);
      edge(point, points[index + 1]?.[i]);
      edge(point, points[index + 1]?.[shifted ? i + 1 : i - 1]);
    });
  });
  context.strokeStyle = color;
  context.lineWidth = 1;
  context.globalAlpha = 0.28;
  context.stroke();
}

function drawMotifs(width, height, color, scale) {
  const size = settings.size;
  const key = [settings.pattern, color, size, scale].join();
  if (key !== spriteKey) {
    sprite = document.createElement('canvas');
    sprite.width = sprite.height = Math.ceil(size * scale);
    const art = sprite.getContext('2d');
    art.translate(sprite.width / 2, sprite.height / 2);
    art.scale(sprite.width / 100, sprite.width / 100);
    art.fillStyle = art.strokeStyle = color;
    motifs[settings.pattern](art);
    spriteKey = key;
  }
  const gap = size * 1.65;
  context.globalAlpha = 0.2;
  for (let j = 0; j <= height / gap + 1; j++) {
    for (let i = -1; i <= width / gap + 1; i++) {
      const seed = i * 1.7 + j * 2.3;
      const [x, y, pull] = warp(
        i * gap + (j & 1 ? gap / 2 : 0) + Math.sin(time * 0.5 + seed) * size * 0.18,
        j * gap + Math.cos(time * 0.4 + seed) * size * 0.18,
        size * 2,
      );
      const side = size * (1 + pull * 0.3);
      context.save();
      context.translate(x, y);
      context.rotate(time * settings.spin / 60 + pull * 0.8);
      context.drawImage(sprite, -side / 2, -side / 2, side, side);
      context.restore();
    }
  }
}

function drawPicture(width, height) {
  if (!picture) return;
  const fit = Math.max(width / picture.width, height / picture.height);
  const w = picture.width * fit;
  const h = picture.height * fit;
  const x = (width - w) / 2;
  const y = (height - h) / 2;
  context.globalAlpha = 1;
  context.drawImage(picture, x, y, w, h);
  if (pointer.strength < 0.01) return;
  // Nested circles, each zoomed a little more, make a soft bulge under the pointer.
  for (let ring = 0; ring < 6; ring++) {
    const zoom = 1 + (ring + 1) * 0.018 * pointer.strength;
    context.save();
    context.beginPath();
    context.arc(pointer.x, pointer.y, settings.size * 2.5 * (1 - ring / 6), 0, Math.PI * 2);
    context.clip();
    context.drawImage(picture, pointer.x + (x - pointer.x) * zoom, pointer.y + (y - pointer.y) * zoom,
      w * zoom, h * zoom);
    context.restore();
  }
}

function render(now) {
  frame = 0;
  if (!enabled || document.hidden) return;
  // About 30 frames a second is smooth enough and leaves time for video.
  if (now - last < 30) { schedule(); return; }
  if (moving()) time += Math.min(now - last, 100) / 1000;
  last = now;
  pointer.x += (target.x - pointer.x) * 0.25;
  pointer.y += (target.y - pointer.y) * 0.25;
  pointer.strength = reduced.matches ? 0 : pointer.strength + (target.strength - pointer.strength) * 0.2;
  const scale = Math.min(1, 1280 / innerWidth, 800 / innerHeight);
  const width = Math.max(1, Math.round(innerWidth * scale));
  const height = Math.max(1, Math.round(innerHeight * scale));
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  context.setTransform(scale, 0, 0, scale, 0, 0);
  context.globalAlpha = 1;
  context.clearRect(0, 0, innerWidth, innerHeight);
  const lightness = document.documentElement.dataset.theme === 'light' ? 34 : 68;
  const color = `hsl(${settings.hue}, 60%, ${lightness}%)`;
  canvas.style.opacity = settings.pattern === 'custom' ? settings.opacity / 100 : '';
  if (settings.pattern === 'custom') drawPicture(innerWidth, innerHeight);
  else if (settings.pattern === 'lattice') drawLattice(innerWidth, innerHeight, color);
  else drawMotifs(innerWidth, innerHeight, color, scale);
  const settling = !reduced.matches && (Math.abs(pointer.x - target.x) > 0.5
    || Math.abs(pointer.y - target.y) > 0.5
    || Math.abs(pointer.strength - target.strength) > 0.01);
  if (moving() || settling) schedule();
}

function stop() {
  if (frame) cancelAnimationFrame(frame);
  frame = 0;
}

function report(text, error) {
  if (error) console.warn(`TwinPlay background: ${text}`, error);
  message.textContent = text;
  message.hidden = !text;
}

function show() {
  playControl.textContent = reduced.matches ? 'Still (reduced motion)' : settings.playing ? 'Pause motion' : 'Play motion';
  playControl.disabled = reduced.matches || !enabled;
  for (const [name, control] of Object.entries(controls)) control.value = settings[name];
  const custom = settings.pattern === 'custom';
  for (const control of [controls.hue, controls.spin]) control.closest('label').hidden = custom;
  controls.opacity.closest('label').hidden = !custom;
  playControl.hidden = custom;
  removeControl.hidden = !picture;
}

function loadPicture(url) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('The saved picture could not be decoded.'));
    image.src = url;
  });
}

// Shrinks the picture on this device so it is small enough to keep in extension storage.
async function shrinkPicture(file) {
  const bitmap = await createImageBitmap(file);
  const fit = Math.min(1, 1280 / bitmap.width, 800 / bitmap.height);
  const small = document.createElement('canvas');
  small.width = Math.max(1, Math.round(bitmap.width * fit));
  small.height = Math.max(1, Math.round(bitmap.height * fit));
  small.getContext('2d').drawImage(bitmap, 0, 0, small.width, small.height);
  bitmap.close();
  return small.toDataURL('image/webp', 0.82);
}

async function choosePicture(file) {
  if (!pictureTypes.includes(file.type)) return report('Choose a PNG, JPEG, WebP or GIF picture.');
  if (file.size > maxPictureBytes) return report('That picture is too big. Choose one under 5 MB.');
  const request = ++pictureRequest;
  let url;
  let image;
  try {
    url = await shrinkPicture(file);
    image = await loadPicture(url);
  } catch (error) {
    return report('That file couldn’t be opened as a picture.', error);
  }
  if (request !== pictureRequest) return;
  picture = image;
  settingsChosen = enabledChosen = true;
  settings.pattern = 'custom';
  setEnabled(true);
  save({ backgroundImage: url, background: { ...settings }, latticeEnabled: true });
}

function removePicture() {
  pictureRequest++;
  picture = null;
  report('');
  change('pattern', 'lattice');
  saving = saving.then(() => chrome.storage.local.remove('backgroundImage'))
    .catch((error) => report('Couldn’t remove the saved picture.', error));
}

function setEnabled(value) {
  if (value && !context) context = canvas.getContext('2d');
  enabled = Boolean(value && context);
  report(value && !context ? 'Background unavailable on this device.' : '');
  enabledControl.checked = enabled;
  canvas.hidden = !enabled;
  document.body.classList.toggle('has-background', enabled);
  if (enabled) schedule();
  else stop();
  show();
}

function save(values) {
  saving = saving.then(() => chrome.storage.local.set(values))
    .catch((error) => report('Couldn’t save the background setting.', error));
}

function change(name, value) {
  settingsChosen = true;
  settings[name] = value;
  show();
  schedule();
  save({ background: { ...settings } });
}

enabledControl.addEventListener('change', () => {
  enabledChosen = true;
  setEnabled(enabledControl.checked);
  save({ latticeEnabled: enabledControl.checked });
});
playControl.addEventListener('click', () => change('playing', !settings.playing));
controls.pattern.addEventListener('change', () => {
  change('pattern', controls.pattern.value);
  report(settings.pattern === 'custom' && !picture ? 'Choose a picture below.' : '');
});
fileControl.addEventListener('change', () => {
  const [file] = fileControl.files;
  // Cleared so that choosing the same file again still counts as a change.
  fileControl.value = '';
  if (file) choosePicture(file);
});
removeControl.addEventListener('click', removePicture);
for (const name of ['hue', 'size', 'spin', 'opacity']) {
  controls[name].addEventListener('input', () => change(name, Number(controls[name].value)));
}

// Capture phase, so the pattern follows the pointer over any control or card.
window.addEventListener('pointermove', (event) => {
  if (!enabled || reduced.matches) return;
  if (!pointer.strength) Object.assign(pointer, { x: event.clientX, y: event.clientY });
  Object.assign(target, { x: event.clientX, y: event.clientY, strength: 1 });
  schedule();
}, { passive: true, capture: true });
document.documentElement.addEventListener('pointerleave', () => { target.strength = 0; schedule(); });
window.addEventListener('resize', schedule, { passive: true });
document.addEventListener('visibilitychange', () => (document.hidden ? stop() : schedule()));
new MutationObserver(schedule).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
reduced.addEventListener('change', () => {
  if (!enabledChosen) setEnabled(!reduced.matches);
  else { show(); schedule(); }
});

chrome.storage.local.get(['latticeEnabled', 'background', 'backgroundImage']).then((saved) => {
  const { latticeEnabled, background, backgroundImage } = saved;
  if (backgroundImage && !pictureRequest) {
    loadPicture(backgroundImage).then((image) => {
      if (pictureRequest) return;
      picture = image;
      show();
      schedule();
    }).catch((error) => report('Couldn’t load your picture. Choose it again.', error));
  }
  if (!settingsChosen && background) {
    if (['lattice', 'custom'].includes(background.pattern) || Object.hasOwn(motifs, background.pattern)) {
      settings.pattern = background.pattern;
    }
    for (const name of ['hue', 'size', 'spin', 'opacity']) {
      if (Number.isFinite(background[name])) {
        settings[name] = Math.min(Number(controls[name].max), Math.max(Number(controls[name].min), background[name]));
      }
    }
    if (typeof background.playing === 'boolean') settings.playing = background.playing;
  }
  if (!enabledChosen) {
    enabledChosen = typeof latticeEnabled === 'boolean';
    setEnabled(enabledChosen ? latticeEnabled : !reduced.matches);
  } else {
    show();
    schedule();
  }
}).catch((error) => report('Couldn’t load the background setting.', error));
