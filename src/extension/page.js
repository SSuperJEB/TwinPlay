// Functions injected into web pages. Each must be fully self-contained.

export function scanVideos() {
  const found = [];
  const walk = (root) => {
    for (const el of root.querySelectorAll('*')) {
      if (el.tagName === 'VIDEO') found.push(el);
      if (el.shadowRoot) walk(el.shadowRoot);
    }
  };
  walk(document);
  return found.map((v) => {
    v.dataset.twinplayId ||= Math.random().toString(36).slice(2);
    return {
      id: v.dataset.twinplayId,
      duration: Number.isFinite(v.duration) ? v.duration : 0,
      area: v.clientWidth * v.clientHeight,
      host: location.hostname || 'local file',
    };
  });
}

export async function driveVideo(id, cmd) {
  const find = (root) => {
    for (const el of root.querySelectorAll('*')) {
      if (el.tagName === 'VIDEO' && el.dataset.twinplayId === id) return el;
      const inner = el.shadowRoot && find(el.shadowRoot);
      if (inner) return inner;
    }
    return null;
  };
  const v = find(document);
  if (!v) return null;

  // Netflix crashes if currentTime is set directly, so go through its own player.
  let netflix = null;
  try {
    const api = window.netflix.appContext.state.playerApp.getAPI().videoPlayer;
    netflix = api.getVideoPlayerBySessionId(api.getAllPlayerSessionIds().at(-1));
  } catch {}

  let error = '';
  if (cmd.volume !== undefined) {
    v.volume = cmd.volume;
    v.muted = cmd.volume === 0;
  }
  if (cmd.speed !== undefined) v.playbackRate = cmd.speed;
  if (cmd.seek !== undefined) {
    if (netflix) netflix.seek(Math.round(cmd.seek * 1000));
    else v.currentTime = cmd.seek;
  }
  if (cmd.pause) netflix ? netflix.pause() : v.pause();
  if (cmd.play) {
    const started = netflix ? netflix.play() : v.play();
    // play() can stay pending while buffering, so don't wait on it for long.
    await Promise.race([
      Promise.resolve(started).catch((e) => { if (e.name === 'NotAllowedError') error = 'blocked'; }),
      new Promise((resolve) => setTimeout(resolve, 250)),
    ]);
  }
  return {
    time: v.currentTime,
    duration: Number.isFinite(v.duration) ? v.duration : 1e9,
    seekable: v.readyState > 0,
    paused: v.paused,
    ready: v.readyState >= 3 && !v.seeking,
    speed: v.playbackRate,
    volume: v.muted ? 0 : v.volume,
    error,
    at: Date.now(), // when this reading was taken, for the sound wave
    protected: Boolean(v.mediaKeys), // uses DRM, so TwinPlay won't mirror it
    box: pictureBox(),
  };

  // Where the video sits in its tab, as fractions. Unknown from inside an embedded frame.
  function pictureBox() {
    if (window !== window.top) return null;
    const r = drawnArea();
    const box = {
      top: Math.max(r.top, 0) / innerHeight,
      right: Math.max(innerWidth - r.right, 0) / innerWidth,
      bottom: Math.max(innerHeight - r.bottom, 0) / innerHeight,
      left: Math.max(r.left, 0) / innerWidth,
    };
    return box.left + box.right < 0.9 && box.top + box.bottom < 0.9 ? box : null;
  }

  // The picture itself, without the black bars a player leaves around a different shape.
  function drawnArea() {
    const r = v.getBoundingClientRect();
    if (!v.videoWidth || !v.videoHeight || getComputedStyle(v).objectFit !== 'contain') return r;
    const scale = Math.min(r.width / v.videoWidth, r.height / v.videoHeight);
    const x = (r.width - v.videoWidth * scale) / 2;
    const y = (r.height - v.videoHeight * scale) / 2;
    return { left: r.left + x, top: r.top + y, right: r.right - x, bottom: r.bottom - y };
  }
}

// Relays only video rectangles between frames. Each parent identifies the child
// by its actual window, so cross-origin iframe coordinates can be translated.
export function installFrameRelay() {
  if (window.__twinplayFrameRelay) return;
  window.__twinplayFrameRelay = true;
  const pending = new Map();
  const frameFor = (root, source) => {
    for (const frame of root.querySelectorAll('iframe, frame')) {
      if (frame.contentWindow === source) return frame;
    }
    for (const element of root.querySelectorAll('*')) {
      const nested = element.shadowRoot && frameFor(element.shadowRoot, source);
      if (nested) return nested;
    }
    return null;
  };
  window.addEventListener('message', (event) => {
    const data = event.data;
    if (!data || typeof data !== 'object' || typeof data.token !== 'string' || !/^[a-f0-9-]{36}$/.test(data.token)) return;
    if (data.type === 'twinplay-crop-result' && event.source === window.parent && pending.has(data.token)) {
      const child = pending.get(data.token);
      pending.delete(data.token);
      child.postMessage(data, '*');
      return;
    }
    if (data.type !== 'twinplay-crop-request') return;
    const frame = frameFor(document, event.source);
    const r = data.rect;
    if (!frame || !r || ![r.left, r.top, r.right, r.bottom, data.width, data.height].every(Number.isFinite) ||
        data.width <= 0 || data.height <= 0 || frame.offsetWidth <= 0 || frame.offsetHeight <= 0) return;
    const bounds = frame.getBoundingClientRect();
    const sx = bounds.width / frame.offsetWidth;
    const sy = bounds.height / frame.offsetHeight;
    const left = bounds.left + frame.clientLeft * sx;
    const top = bounds.top + frame.clientTop * sy;
    const translated = {
      left: Math.max(0, left + r.left * frame.clientWidth * sx / data.width),
      top: Math.max(0, top + r.top * frame.clientHeight * sy / data.height),
      right: Math.min(innerWidth, left + r.right * frame.clientWidth * sx / data.width),
      bottom: Math.min(innerHeight, top + r.bottom * frame.clientHeight * sy / data.height),
    };
    if (translated.right <= translated.left || translated.bottom <= translated.top) return;
    if (window === window.top) {
      event.source.postMessage({ type: 'twinplay-crop-result', token: data.token, rect: translated, width: innerWidth, height: innerHeight }, '*');
    } else {
      pending.set(data.token, event.source);
      setTimeout(() => pending.delete(data.token), 2000);
      window.parent.postMessage({ type: 'twinplay-crop-request', token: data.token, rect: translated, width: innerWidth, height: innerHeight }, '*');
    }
  });
}

export async function locateInTab(id) {
  const find = (root) => {
    for (const el of root.querySelectorAll('*')) {
      if (el.tagName === 'VIDEO' && el.dataset.twinplayId === id) return el;
      const inner = el.shadowRoot && find(el.shadowRoot);
      if (inner) return inner;
    }
    return null;
  };
  const video = find(document);
  if (!video || window === window.top) return null;
  const bounds = video.getBoundingClientRect();
  // Leave out the black bars a player puts around a picture of a different shape.
  let x = 0;
  let y = 0;
  if (video.videoWidth && video.videoHeight && getComputedStyle(video).objectFit === 'contain') {
    const scale = Math.min(bounds.width / video.videoWidth, bounds.height / video.videoHeight);
    x = (bounds.width - video.videoWidth * scale) / 2;
    y = (bounds.height - video.videoHeight * scale) / 2;
  }
  const rect = { left: Math.max(0, bounds.left + x), top: Math.max(0, bounds.top + y),
    right: Math.min(innerWidth, bounds.right - x), bottom: Math.min(innerHeight, bounds.bottom - y) };
  if (rect.right <= rect.left || rect.bottom <= rect.top) return null;
  const token = crypto.randomUUID();
  return new Promise((resolve) => {
    const finish = (box) => { clearTimeout(timer); window.removeEventListener('message', answer); resolve(box); };
    const answer = (event) => {
      const data = event.data;
      if (event.source !== window.parent || data?.type !== 'twinplay-crop-result' || data.token !== token) return;
      const r = data.rect;
      if (!r || ![r.left, r.top, r.right, r.bottom, data.width, data.height].every(Number.isFinite) ||
          data.width <= 0 || data.height <= 0) return finish(null);
      const box = { left: r.left / data.width, top: r.top / data.height,
        right: 1 - r.right / data.width, bottom: 1 - r.bottom / data.height };
      finish(box.left >= 0 && box.top >= 0 && box.right >= 0 && box.bottom >= 0 &&
        box.left + box.right < 0.9 && box.top + box.bottom < 0.9 ? box : null);
    };
    const timer = setTimeout(() => finish(null), 800);
    window.addEventListener('message', answer);
    window.parent.postMessage({ type: 'twinplay-crop-request', token, rect, width: innerWidth, height: innerHeight }, '*');
  });
}

// `keys` maps key codes to actions, as chosen in TwinPlay.
export function hookKeys(locked, keys) {
  window.__twinLocked = locked;
  window.__twinKeys = keys;
  // Expires on its own so keys behave normally again if the panel is closed.
  window.__twinUntil = Date.now() + 70000;
  if (window.__twinHooked) return;
  window.__twinHooked = true;
  for (const type of ['keydown', 'keyup', 'keypress']) {
    window.addEventListener(type, (e) => {
      const action = window.__twinKeys[e.code];
      if (!action || !window.__twinLocked || Date.now() > window.__twinUntil) return;
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      const target = e.composedPath()[0];
      if (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (type === 'keydown' && !(e.repeat && action === 'toggle')) {
        chrome.runtime.sendMessage({ twinplay: action });
      }
    }, true);
  }
}
