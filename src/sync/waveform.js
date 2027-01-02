// SOUND WAVES: measures loudness while a video plays, either from a player inside
// TwinPlay or from a tab you share. Everything stays in memory; nothing is saved or uploaded.
const BUCKET_SECONDS = 0.1;

// Files each loudness reading under the video's own time, using two clock readings
// around it. If the video paused, buffered or jumped in between, the readings are dropped.
export function placePeaks(samples, peaks, from, to) {
  const playing = (status) => status && !status.paused && status.ready && status.seekable;
  if (!playing(from) || !playing(to)) return;
  const elapsed = to.at - from.at;
  const moved = to.time - from.time;
  if (elapsed <= 0 || elapsed > 2500 || Math.abs(moved - (elapsed / 1000) * from.speed) > 0.25) return;
  for (const { at, peak } of peaks) {
    if (at <= from.at || at > to.at) continue;
    // A reading describes the 0.1 s before it arrived.
    const time = from.time + ((at - from.at) / elapsed) * moved - 0.05 * from.speed;
    if (time < 0) continue;
    const bucket = Math.floor(time / BUCKET_SECONDS);
    samples.set(bucket, Math.max(samples.get(bucket) ?? 0, peak));
  }
}

const sameSource = (a, b) => a && b && a.kind === b.kind && a.tabId === b.tabId &&
  a.frameId === b.frameId && a.id === b.id && a.key === b.key;

export function createWaveforms(onChange) {
  const entries = new Map();

  function get(video) {
    if (!entries.has(video)) entries.set(video, { samples: new Map(), capture: null, failed: '' });
    return entries.get(video);
  }

  function stop(video) {
    const entry = entries.get(video);
    if (!entry?.capture) return;
    const capture = entry.capture;
    entry.capture = null;
    capture.stream.getTracks().forEach((track) => track.stop());
    capture.context?.close().catch((error) => console.error('Could not close waveform audio:', error));
    onChange();
  }

  function clear(video) {
    stop(video);
    entries.delete(video);
  }

  async function listen(video, source, entry, stream, live) {
    // Claimed straight away, so a second call can't start listening twice.
    const capture = { source, stream, live, context: null, peaks: [], last: null, quiet: 0 };
    entry.capture = capture;
    try {
      const context = new AudioContext();
      capture.context = context;
      await context.audioWorklet.addModule(new URL('peak-worklet.js', import.meta.url).href);
      await context.resume();
      if (video.source !== source || entry.capture !== capture) throw new Error('The selected video changed. Try again.');
      if (stream.getAudioTracks().some((track) => track.readyState === 'ended')) {
        throw new Error('Sharing ended. Try again.');
      }
      const node = new AudioWorkletNode(context, 'peaks');
      context.createMediaStreamSource(stream).connect(node);
      node.connect(context.destination); // the node outputs silence
      node.port.onmessage = ({ data }) => {
        if (entry.capture !== capture) return;
        if (!sameSource(video.source, source)) {
          clear(video);
          return;
        }
        capture.peaks.push({ at: Date.now(), peak: data });
        if (capture.peaks.length > 50) capture.peaks.shift();
        const status = video.status;
        if (!status || status === capture.last) return;
        placePeaks(entry.samples, capture.peaks, capture.last, status);
        const heard = capture.peaks.filter((each) => each.at <= status.at);
        if (!status.paused) {
          capture.quiet = heard.some((each) => each.peak > 0.005) ? 0 : capture.quiet + heard.length;
        }
        capture.peaks = capture.peaks.filter((each) => each.at > status.at);
        capture.last = status;
      };
      for (const track of stream.getTracks()) {
        track.addEventListener('ended', () => {
          if (entry.capture !== capture) return;
          stop(video);
          if (live) onChange('Tab sharing ended. The sound wave collected so far is still on the timeline.');
        });
      }
      onChange();
    } catch (error) {
      if (entry.capture === capture) entry.capture = null;
      stream.getTracks().forEach((track) => track.stop());
      if (capture.context && capture.context.state !== 'closed') await capture.context.close();
      throw error;
    }
  }

  // A player inside TwinPlay needs no permission: listen to it once it is playing.
  function follow(video) {
    const source = video.source;
    if (source?.kind !== 'here' || source.element.paused || source.element.readyState < 3) return;
    const entry = get(video);
    if (entry.capture || entry.failed) return;
    let stream;
    try {
      stream = source.element.captureStream();
    } catch {
      entry.failed = 'This video’s host doesn’t allow its sound to be measured.';
      return;
    }
    if (!stream.getAudioTracks().length) {
      entry.failed = 'This video has no sound the browser can play.';
      stream.getTracks().forEach((track) => track.stop());
      return;
    }
    listen(video, source, entry, stream, false).catch((error) => {
      entry.failed = `Couldn’t read the sound: ${error.message}`;
      onChange();
    });
  }

  // A website's tab has to be shared by you. The same share gives picture and sound.
  async function share(video) {
    const source = video.source;
    const entry = get(video);
    const stream = await navigator.mediaDevices.getDisplayMedia({
      video: { displaySurface: 'browser' },
      audio: true,
      selfBrowserSurface: 'exclude',
      surfaceSwitching: 'exclude',
      monitorTypeSurfaces: 'exclude',
    });
    if (video.source !== source || entries.get(video) !== entry) {
      stream.getTracks().forEach((track) => track.stop());
      throw new Error('The selected video changed. Try again.');
    }
    if (!stream.getAudioTracks().length) {
      stream.getTracks().forEach((track) => track.stop());
      throw new Error('No audio was shared. Choose the video’s browser tab and enable tab audio.');
    }
    const surface = stream.getVideoTracks()[0]?.getSettings().displaySurface;
    if (surface && surface !== 'browser') {
      stream.getTracks().forEach((track) => track.stop());
      throw new Error('Choose the video’s browser tab, not a window or screen.');
    }

    stop(video);
    await listen(video, source, entry, stream, true);
  }

  return {
    share,
    follow,
    stop,
    clear,
    isCapturing: (video) => Boolean(entries.get(video)?.capture),
    isSilent: (video) => (entries.get(video)?.capture?.quiet ?? 0) > 50, // about 5 s of nothing
    liveStream: (video) => (entries.get(video)?.capture?.live ? entries.get(video).capture.stream : null),
    failure: (video) => entries.get(video)?.failed ?? '',
    samples: (video) => entries.get(video)?.samples,
    bucketSeconds: BUCKET_SECONDS,
  };
}
