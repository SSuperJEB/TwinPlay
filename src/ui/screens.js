// THE SCREENS: the pictures shown inside TwinPlay. Each is either a player of our
// own, or a live view of a tab you chose to share.
//
// draw() is given one entry per card: { id, name, color, player, stream, box }

// Which view buttons apply. Any picture can be cropped; only a live view has sharing to stop.
export const viewOptions = ({ player, stream }) => ({ crop: Boolean(player || stream), stop: Boolean(stream) });

export function createScreens(box, { onTouch, onError, onStopSharing }) {
  const figures = new Map(); // id -> the figure on screen
  let order = [];
  let widths = {};
  let preset = 'side';
  let pip = { width: 30, x: 1, y: 1 };
  let changed = false;
  let writing = Promise.resolve();
  let dragging = null;
  let sizing = null;
  let positionFrame = 0;
  const narrow = matchMedia('(max-width: 600px)');
  const presetChoice = document.getElementById('screenPreset');
  const overlayHelp = document.getElementById('overlayHelp');
  const clamp = (n, low, high) => Math.min(high, Math.max(low, n));

  function positionOverlay() {
    positionFrame = 0;
    for (const figure of figures.values()) {
      if (figure.classList.contains('overlay-inset')) continue;
      const picture = figure.querySelector('.live-frame, video:not(.live)');
      if (!picture) continue;
      const figureBounds = figure.getBoundingClientRect();
      const bounds = picture.getBoundingClientRect();
      const grip = figure.querySelector('.resize');
      grip.style.left = `${bounds.right - figureBounds.left - 11}px`;
      grip.style.top = `${bounds.bottom - figureBounds.top - 11}px`;
      grip.style.right = 'auto';
      grip.style.bottom = 'auto';
    }
    const base = box.querySelector('.overlay-base .live-frame, .overlay-base video:not(.live)');
    const inset = box.querySelector('.overlay-inset');
    if (!base || !inset) return;
    const bounds = box.getBoundingClientRect();
    const background = base.getBoundingClientRect();
    inset.style.width = `${background.width * pip.width / 100}px`;
    const small = inset.getBoundingClientRect();
    const x = background.left - bounds.left + Math.max(0, background.width - small.width) * pip.x;
    const y = background.top - bounds.top + Math.max(0, background.height - small.height) * pip.y;
    inset.style.left = `${x}px`;
    inset.style.top = `${y}px`;
  }
  function schedulePosition() {
    if (!positionFrame) positionFrame = requestAnimationFrame(positionOverlay);
  }
  new ResizeObserver(schedulePosition).observe(box);

  function orderedIds() {
    return [...figures.keys()].sort((a, b) => {
      const ai = order.indexOf(a);
      const bi = order.indexOf(b);
      return (ai < 0 ? order.length + a : ai) - (bi < 0 ? order.length + b : bi);
    });
  }

  // Until you choose a size, one view gets the whole row and several share it.
  const widthOf = (id) => widths[id] ??
    (figures.size === 1 || (preset === 'overlay' && orderedIds()[0] === id) ? 12 : 6);

  function renderLayout() {
    const ids = orderedIds();
    const overlay = preset === 'overlay' && ids.length >= 2;
    presetChoice.value = preset;
    overlayHelp.hidden = !overlay;
    box.classList.toggle('overlaid', overlay);
    box.parentElement.hidden = ids.length === 0;
    ids.forEach((id, index) => {
      const figure = figures.get(id);
      const inset = overlay && index === 1;
      const base = overlay && index === 0;
      figure.classList.toggle('overlay-base', overlay && index === 0);
      figure.classList.toggle('overlay-inset', inset);
      figure.style.order = index;
      figure.style.setProperty('--screen-width', preset === 'stack' ? 12 : widthOf(id));
      figure.style.setProperty('--base-width', widthOf(id));
      figure.style.setProperty('--pip-width', `${pip.width}%`);
      // The small overlay is placed with inline styles; a view that stops being it must drop them.
      if (inset) {
        const grip = figure.querySelector('.resize');
        for (const property of ['left', 'top', 'right', 'bottom']) grip.style.removeProperty(property);
      } else {
        for (const property of ['left', 'top', 'width']) figure.style.removeProperty(property);
      }
      // The small picture is only a picture, so you can drag it anywhere on it.
      const player = figure.querySelector('video:not(.live)');
      if (player) player.controls = !inset;
      figure.querySelector('.move-earlier').disabled = index === 0;
      figure.querySelector('.move-later').disabled = index === ids.length - 1;
      figure.querySelector('.smaller').disabled = inset ? pip.width <= 20 : (narrow.matches && !base) || widthOf(id) <= 3;
      figure.querySelector('.larger').disabled = inset ? pip.width >= 55 : (narrow.matches && !base) || widthOf(id) >= 12;
    });
    schedulePosition();
  }
  narrow.addEventListener('change', renderLayout);

  function save() {
    changed = true;
    const screenLayout = { order: [...order], widths: { ...widths }, preset, pip: { ...pip } };
    writing = writing.then(() => chrome.storage.local.set({ screenLayout }))
      .catch((error) => onError(`Couldn’t save the video layout: ${error.message}`));
  }

  chrome.storage.local.get('screenLayout').then(({ screenLayout }) => {
    if (changed || !screenLayout) return;
    if (Array.isArray(screenLayout.order)) {
      order = [...new Set(screenLayout.order.filter((id) => Number.isSafeInteger(id) && id > 0))];
    }
    if (screenLayout.widths && typeof screenLayout.widths === 'object') {
      for (const [id, width] of Object.entries(screenLayout.widths)) {
        if (/^[1-9]\d*$/.test(id) && Number.isFinite(width) && width >= 3 && width <= 12) widths[id] = width;
      }
    }
    if (['side', 'stack', 'overlay'].includes(screenLayout.preset)) preset = screenLayout.preset;
    const stored = screenLayout.pip;
    if (stored && [stored.width, stored.x, stored.y].every(Number.isFinite)) {
      pip = { width: clamp(stored.width, 20, 55), x: clamp(stored.x, 0, 1), y: clamp(stored.y, 0, 1) };
    }
    renderLayout();
  }).catch((error) => onError(`Couldn’t load the video layout: ${error.message}`));

  function move(id, target) {
    if (id === target) return;
    // Keep unavailable cards in the saved order, so stopping a share doesn't reset it.
    const all = [...order];
    for (const key of orderedIds()) if (!all.includes(key)) all.push(key);
    const after = all.indexOf(id) < all.indexOf(target);
    all.splice(all.indexOf(id), 1);
    all.splice(all.indexOf(target) + (after ? 1 : 0), 0, id);
    const [wasFirst] = orderedIds();
    order = all;
    const [first] = orderedIds();
    // A new background takes over the old one's size.
    if (preset === 'overlay' && first !== wasFirst) {
      const sizes = [widths[wasFirst], widths[first]];
      [first, wasFirst].forEach((key, i) => {
        if (sizes[i] === undefined) delete widths[key];
        else widths[key] = sizes[i];
      });
    }
    renderLayout();
    save();
  }

  function clearDrag() {
    for (const figure of figures.values()) figure.classList.remove('drop-target');
    dragging = null;
  }

  function addResizing(figure, id) {
    const grip = figure.querySelector('.resize');
    grip.onpointerdown = (event) => {
      const inset = figure.classList.contains('overlay-inset');
      const base = figure.classList.contains('overlay-base');
      if (event.button !== 0 || (narrow.matches && !inset && !base)) return;
      event.preventDefault();
      const from = inset ? pip.width : preset === 'stack' ? 12 : widthOf(id);
      const background = box.querySelector('.overlay-base .live-frame, .overlay-base video:not(.live)');
      sizing = { pointer: event.pointerId, x: event.clientX, y: event.clientY, from, inset,
        boxWidth: inset && background ? background.getBoundingClientRect().width : box.clientWidth };
      grip.setPointerCapture(event.pointerId);
    };
    grip.onpointermove = (event) => {
      if (sizing?.pointer !== event.pointerId) return;
      // Measured from where the drag began, so reflowing views can't make it jump.
      const across = event.clientX - sizing.x;
      const down = (event.clientY - sizing.y) * 16 / 9;
      const travel = Math.abs(across) > Math.abs(down) ? across : down;
      if (sizing.inset) pip.width = clamp(sizing.from + travel * 100 / sizing.boxWidth, 20, 55);
      else {
        if (preset === 'stack') { preset = 'side'; widths = Object.fromEntries(orderedIds().map((key) => [key, 12])); }
        widths[id] = clamp(sizing.from + travel * 12 / (sizing.boxWidth + 12), 3, 12);
      }
      renderLayout();
    };
    grip.onpointerup = grip.onpointercancel = grip.onlostpointercapture = () => {
      if (!sizing) return;
      const resized = (sizing.inset ? pip.width : widthOf(id)) !== sizing.from;
      sizing = null;
      if (resized) save();
    };
  }

  function figureFor(video) {
    let figure = figures.get(video.id);
    if (!figure) {
      figure = document.createElement('figure');
      figure.className = 'screen';
      figure.innerHTML = `<figcaption>
        <span class="screen-handle" title="Drag onto another video to move it"></span>
        <span class="screen-controls">
          <button class="stop-share" type="button" title="Ends this live view. The sound wave collected so far is kept." hidden>Stop sharing</button>
          <button class="crop-start" type="button" title="Crop this video" hidden>Crop</button>
          <button class="move-earlier" type="button" title="Move earlier">←</button>
          <button class="move-later" type="button" title="Move later">→</button>
          <button class="smaller" type="button" title="Make smaller">−</button>
          <button class="larger" type="button" title="Make larger">+</button>
        </span>
      </figcaption><div class="resize" title="Drag to resize" aria-hidden="true"></div>`;
      addResizing(figure, video.id);
      figure.onpointerdown = (event) => {
        onTouch(video.id);
        const inset = figure.classList.contains('overlay-inset');
        const grabbed = event.target.closest('.screen-handle') || (inset && !event.target.closest('button, .resize, .crop-editor'));
        if (event.button !== 0 || !grabbed) return;
        dragging = { id: video.id, pointer: event.pointerId, target: null, inset,
          x: event.clientX, y: event.clientY, fromX: pip.x, fromY: pip.y };
        figure.setPointerCapture(event.pointerId);
        event.preventDefault();
      };
      figure.onpointermove = (event) => {
        if (!dragging || dragging.pointer !== event.pointerId) return;
        if (dragging.inset) {
          const base = box.querySelector('.overlay-base .live-frame, .overlay-base video:not(.live)')?.getBoundingClientRect();
          const small = figure.getBoundingClientRect();
          if (!base) return;
          pip.x = clamp(dragging.fromX + (event.clientX - dragging.x) / Math.max(1, base.width - small.width), 0, 1);
          pip.y = clamp(dragging.fromY + (event.clientY - dragging.y) / Math.max(1, base.height - small.height), 0, 1);
          schedulePosition();
          return;
        }
        const target = document.elementFromPoint(event.clientX, event.clientY)?.closest('.screen');
        for (const [id, other] of figures) {
          other.classList.toggle('drop-target', other === target && id !== video.id);
        }
        dragging.target = [...figures].find(([id, other]) => other === target && id !== video.id)?.[0] ?? null;
      };
      figure.onpointerup = (event) => {
        if (!dragging || dragging.pointer !== event.pointerId) return;
        const target = dragging.target;
        const inset = dragging.inset;
        clearDrag();
        if (inset) { save(); return; }
        if (target !== null) move(video.id, target);
      };
      figure.onpointercancel = clearDrag;
      figure.onlostpointercapture = clearDrag;
      figure.querySelector('.stop-share').onclick = () => onStopSharing(video.id);
      figure.querySelector('.crop-start').onclick = () => startCrop(video.id);
      figure.querySelector('.move-earlier').onclick = () => {
        const ids = orderedIds();
        const index = ids.indexOf(video.id);
        if (index > 0) move(video.id, ids[index - 1]);
      };
      figure.querySelector('.move-later').onclick = () => {
        const ids = orderedIds();
        const index = ids.indexOf(video.id);
        if (index < ids.length - 1) move(video.id, ids[index + 1]);
      };
      for (const [selector, delta] of [['.smaller', -3], ['.larger', 3]]) {
        figure.querySelector(selector).onclick = () => {
          if (figure.classList.contains('overlay-inset')) pip.width = clamp(pip.width + delta * 2, 20, 55);
          else {
            if (preset === 'stack') { preset = 'side'; widths = Object.fromEntries(orderedIds().map((key) => [key, 12])); }
            widths[video.id] = clamp(widthOf(video.id) + delta, 3, 12);
          }
          renderLayout();
          save();
        };
      }
      figures.set(video.id, figure);
      box.append(figure);
    }
    return figure;
  }

  // Viewer-chosen crops, as fractions cut from each side. They replace the automatic player crop.
  const crops = new Map();
  let editing = null;
  let lastVideos = [];

  function startCrop(id) {
    const video = lastVideos.find((each) => each.id === id);
    const figure = figures.get(id);
    if (!video || !viewOptions(video).crop || !figure) return;
    editing?.editor.remove();
    // A player's box is just where it sits on this page; only a live view starts from it.
    const rect = { left: 0, top: 0, right: 0, bottom: 0, ...(crops.get(id) ?? (video.stream ? video.box : null)) };
    const editor = document.createElement('div');
    editor.className = 'crop-editor';
    editor.innerHTML = `<div class="crop-rect"><span class="crop-corner" title="Drag to resize"></span></div>
      <span class="crop-actions"><button type="button" class="crop-apply">Apply</button>
      <button type="button" class="crop-reset">Reset</button><button type="button" class="crop-cancel">Cancel</button></span>`;
    editing = { id, rect, editor };
    (video.player ? figure : figure.querySelector('.live-frame')).append(editor);
    draw(lastVideos);
    const box = editor.querySelector('.crop-rect');
    const show = () => Object.assign(box.style, {
      left: `${rect.left * 100}%`, top: `${rect.top * 100}%`, right: `${rect.right * 100}%`, bottom: `${rect.bottom * 100}%`,
    });
    show();
    box.onpointerdown = (event) => {
      if (event.button !== 0) return;
      event.stopPropagation();
      event.preventDefault();
      box.setPointerCapture(event.pointerId);
      const resize = event.target.classList.contains('crop-corner');
      const start = { x: event.clientX, y: event.clientY, ...rect };
      const area = editor.getBoundingClientRect();
      box.onpointermove = (move) => {
        const dx = (move.clientX - start.x) / area.width;
        const dy = (move.clientY - start.y) / area.height;
        if (resize) {
          rect.right = clamp(start.right - dx, 0, 1 - rect.left - 0.1);
          rect.bottom = clamp(start.bottom - dy, 0, 1 - rect.top - 0.1);
        } else {
          const w = 1 - start.left - start.right;
          const h = 1 - start.top - start.bottom;
          rect.left = clamp(start.left + dx, 0, 1 - w);
          rect.top = clamp(start.top + dy, 0, 1 - h);
          rect.right = 1 - w - rect.left;
          rect.bottom = 1 - h - rect.top;
        }
        show();
      };
      box.onpointerup = () => { box.onpointermove = null; };
    };
    const finish = () => { editor.remove(); editing = null; draw(lastVideos); };
    editor.querySelector('.crop-apply').onclick = () => { crops.set(id, { ...rect }); finish(); };
    editor.querySelector('.crop-reset').onclick = () => { crops.delete(id); finish(); };
    editor.querySelector('.crop-cancel').onclick = finish;
  }

  function liveView(figure) {
    let view = figure.querySelector('video.live');
    if (!view) {
      const frame = document.createElement('div');
      frame.className = 'live-frame';
      view = document.createElement('video');
      view.className = 'live';
      view.muted = true; // the tab itself is already making the sound
      view.autoplay = true;
      frame.append(view);
      figure.append(frame);
    }
    return view;
  }

  function draw(videos) {
    lastVideos = videos;
    for (const [id, figure] of figures) {
      const video = videos.find((each) => each.id === id);
      if (video?.player || video?.stream) continue;
      if (editing?.id === id) editing = null;
      figure.remove();
      figures.delete(id);
    }

    for (const video of videos) {
      if (!video.player && !video.stream) continue;
      const figure = figureFor(video);
      figure.style.setProperty('--video', video.color);
      figure.querySelector('.screen-handle').textContent =
        video.player ? video.name : `${video.name} · live view of its tab`;
      const stop = figure.querySelector('.stop-share');
      const options = viewOptions(video);
      stop.hidden = !options.stop;
      figure.querySelector('.crop-start').hidden = !options.crop || editing?.id === video.id;
      stop.setAttribute('aria-label', `Stop sharing ${video.name}. Its sound wave is kept.`);
      for (const [selector, label] of [
        ['.move-earlier', 'Move earlier'], ['.move-later', 'Move later'],
        ['.smaller', 'Make smaller'], ['.larger', 'Make larger'],
      ]) figure.querySelector(selector).setAttribute('aria-label', `${label}: ${video.name}`);

      for (const old of figure.querySelectorAll('video')) {
        if (old !== video.player && !(video.stream && old.classList.contains('live'))) {
          if (old.classList.contains('live')) old.parentElement.remove();
          else old.remove();
        }
      }
      if (video.player) {
        const cut = editing?.id === video.id ? null : crops.get(video.id);
        const wide = cut ? 1 - cut.left - cut.right : 1;
        const high = cut ? 1 - cut.top - cut.bottom : 1;
        figure.style.setProperty('--player-aspect',
          (video.player.videoWidth || 16) * wide / ((video.player.videoHeight || 9) * high));
        // Cuts only the picture, so the player's own controls stay whole.
        video.player.style.objectViewBox = cut
          ? `inset(${[cut.top, cut.right, cut.bottom, cut.left].map((side) => `${side * 100}%`).join(' ')})` : '';
        if (video.player.parentNode !== figure) figure.append(video.player);
        if (editing?.id === video.id) {
          const { offsetLeft, offsetTop, offsetWidth, offsetHeight } = video.player;
          Object.assign(editing.editor.style, { inset: 'auto', left: `${offsetLeft}px`, top: `${offsetTop}px`,
            width: `${offsetWidth}px`, height: `${offsetHeight}px` });
        }
        continue;
      }
      const view = liveView(figure);
      if (view.srcObject !== video.stream) view.srcObject = video.stream;
      // While editing, show the whole tab so the crop can grow back out.
      const crop = editing?.id === video.id ? null : crops.get(video.id) ?? video.box;
      const width = crop ? 1 - crop.left - crop.right : 1;
      const height = crop ? 1 - crop.top - crop.bottom : 1;
      const frame = view.parentElement;
      const aspect = (view.videoWidth || 16) * width / ((view.videoHeight || 9) * height);
      frame.style.setProperty('--aspect', aspect);
      view.style.width = `${100 / width}%`;
      view.style.height = `${100 / height}%`;
      view.style.left = `${crop ? -100 * crop.left / width : 0}%`;
      view.style.top = `${crop ? -100 * crop.top / height : 0}%`;
    }
    renderLayout();
  }

  function reset() {
    order = [];
    widths = {};
    preset = 'side';
    pip = { width: 30, x: 1, y: 1 };
    renderLayout();
    save();
  }

  presetChoice.onchange = () => {
    preset = presetChoice.value;
    if (preset === 'side') widths = {};
    renderLayout();
    save();
  };
  document.getElementById('swapViews').onclick = () => {
    const [background, small] = orderedIds();
    move(small, background);
  };
  for (const button of overlayHelp.querySelectorAll('.pip-corner')) {
    button.onclick = () => {
      pip.x = button.dataset.corner.endsWith('right') ? 1 : 0;
      pip.y = button.dataset.corner.startsWith('bottom') ? 1 : 0;
      schedulePosition();
      save();
    };
  }
  return { draw, reset };
}
