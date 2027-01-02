// THE TIMELINE: one coloured bar per video, like a video editor.
// The white line is "now". Drag a bar to slide that video earlier or later.
//
// draw() is given:
//   { head, videos: [{ id, tag, name, color, offset, duration, state }], notes: [{ color, text }] }
// where `offset` means: the video's own time = timeline time + offset,
// `state` says what the lane's sound wave should be showing, and `notes` are for
// videos that can't have a lane.

export function createTimeline(box, { onSeek, onShift, formatTime }) {
  const lanes = box.querySelector('.lanes');
  const playhead = box.querySelector('.playhead');
  const empty = box.querySelector('.empty');
  const noteList = box.querySelector('.notes');
  const rows = new Map(); // id -> the row on screen
  let zoom = 0;           // 0 shows everything, otherwise seconds from edge to edge
  let view = { start: 0, span: 1 };
  let drag = null;
  let model = { head: 0, videos: [] };

  const percent = (time) => ((time - view.start) / view.span) * 100;

  function draw(newModel) {
    model = newModel;
    if (drag) return; // don't move things out from under the pointer
    const { head, videos } = model;
    empty.hidden = videos.length > 0;
    playhead.hidden = videos.length === 0;

    if (zoom) {
      view = { start: head - zoom / 2, span: zoom };
    } else if (videos.length > 0) {
      const start = Math.min(...videos.map((v) => -v.offset));
      const end = Math.max(...videos.map((v) => v.duration - v.offset));
      view = { start, span: Math.max(end - start, 1) };
    }
    playhead.style.setProperty('--at', percent(head) / 100);

    for (const [id, row] of rows) {
      if (!videos.some((v) => v.id === id)) {
        row.remove();
        rows.delete(id);
      }
    }
    for (const video of videos) drawRow(video);

    const notes = model.notes ?? [];
    const written = notes.map((note) => note.text).join('\n');
    if (noteList.dataset.written !== written) {
      noteList.dataset.written = written;
      noteList.replaceChildren(...notes.map((note) => {
        const item = document.createElement('li');
        item.style.setProperty('--video', note.color);
        item.textContent = note.text;
        return item;
      }));
    }
  }

  function drawRow(video) {
    let row = rows.get(video.id);
    if (!row) {
      row = document.createElement('div');
      row.className = 'lane';
      row.innerHTML = '<div class="lane-head"><b class="lane-tag"></b><span class="lane-name"></span><span class="lane-now"></span></div><div class="track"><div class="bar"></div><canvas class="waveform" aria-hidden="true"></canvas><div class="ticks"></div></div><p class="wave-state"></p>';
      row.querySelector('.bar').onpointerdown = (event) => startDrag(event, video.id, row);
      rows.set(video.id, row);
      lanes.append(row);
    }
    row.style.setProperty('--video', video.color);
    row.querySelector('.lane-tag').textContent = video.tag;
    row.querySelector('.lane-name').textContent = video.name;
    const own = model.head + video.offset;
    row.querySelector('.lane-now').textContent =
      own < 0 ? 'starts later' : own > video.duration ? 'finished' : `now at ${formatTime(video.actualTime, true)}`;
    const state = row.querySelector('.wave-state');
    state.dataset.level = video.state.level;
    if (state.textContent !== video.state.text) state.textContent = video.state.text;

    const bar = row.querySelector('.bar');
    bar.style.left = `${percent(-video.offset)}%`;
    bar.style.width = `${(video.duration / view.span) * 100}%`;
    drawWaveform(row.querySelector('.waveform'), video);

    // Time marks show each video's OWN clock, which helps when lining up.
    const step = [1, 2, 5, 10, 30, 60, 300, 600, 900, 1800, 3600].find((s) => s >= view.span / 6) ?? 3600;
    const first = Math.ceil(Math.max(0, view.start + video.offset) / step) * step;
    const last = Math.min(video.duration, view.start + view.span + video.offset);
    const marks = [];
    for (let time = first; time <= last; time += step) {
      const at = percent(time - video.offset);
      if (at > 92) break;
      const mark = document.createElement('span');
      mark.style.left = `${at}%`;
      mark.textContent = formatTime(time);
      marks.push(mark);
    }
    row.querySelector('.ticks').replaceChildren(...marks);
  }

  function drawWaveform(canvas, video) {
    const width = Math.round(canvas.clientWidth);
    const height = Math.round(canvas.clientHeight);
    if (!width || !height) return;
    const scale = window.devicePixelRatio || 1;
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    const context = canvas.getContext('2d');
    context.scale(scale, scale);
    context.fillStyle = video.color;
    const middle = (height - 15) / 2 + 1; // the time marks sit underneath

    // A faint centre line across the video's bar shows where sound would be drawn.
    const from = Math.max(0, percent(-video.offset) * width / 100);
    const to = Math.min(width, percent(video.duration - video.offset) * width / 100);
    context.globalAlpha = 0.3;
    if (to > from) context.fillRect(from, middle - 0.5, to - from, 1);
    context.globalAlpha = 1;

    // Level-meter bars: 2px wide with a 1px gap. Each reading covers its real share
    // of the bar, so zooming in never leaves holes.
    const slot = 3;
    const across = (video.bucketSeconds / view.span) * width;
    const peaks = new Map();
    for (const [bucket, peak] of video.samples ?? []) {
      const ownTime = bucket * video.bucketSeconds;
      const left = percent(ownTime - video.offset) * width / 100;
      for (let x = Math.floor(left / slot); x * slot < left + across; x++) {
        if (x >= 0 && x * slot < width) peaks.set(x, Math.max(peaks.get(x) ?? 0, peak));
      }
    }
    context.beginPath();
    for (const [x, peak] of peaks) {
      const half = Math.max(1, Math.sqrt(Math.min(peak, 1)) * (middle - 4));
      context.roundRect(x * slot, middle - half, 2, half * 2, 1);
    }
    context.fill();
  }

  function startDrag(event, id, row) {
    const track = row.querySelector('.track');
    const bar = row.querySelector('.bar');
    const width = track.getBoundingClientRect().width;
    drag = { x: event.clientX, seconds: 0 };
    bar.setPointerCapture(event.pointerId);
    row.classList.add('dragging');

    bar.onpointermove = (move) => {
      const pixels = move.clientX - drag.x;
      drag.seconds = (pixels / width) * view.span;
      for (const part of [bar, row.querySelector('.waveform'), row.querySelector('.ticks')]) part.style.translate = `${pixels}px`;
      const amount = Math.abs(drag.seconds);
      row.querySelector('.lane-now').textContent =
        `moving ${amount < 60 ? `${amount.toFixed(2)}s` : formatTime(amount)} ${drag.seconds > 0 ? 'later' : 'earlier'}`;
    };

    const finish = (end) => {
      const moved = Math.abs(end.clientX - drag.x) > 3;
      const { seconds } = drag;
      drag = null;
      bar.onpointermove = bar.onpointerup = bar.onpointercancel = null;
      row.classList.remove('dragging');
      for (const part of [bar, row.querySelector('.waveform'), row.querySelector('.ticks')]) part.style.translate = '';
      if (end.type === 'pointercancel') return;
      if (moved) return onShift(id, seconds);
      // A click without dragging jumps to that spot.
      const box = track.getBoundingClientRect();
      onSeek(view.start + ((end.clientX - box.left) / box.width) * view.span);
    };
    bar.onpointerup = bar.onpointercancel = finish;
  }

  return {
    draw,
    refresh() {
      draw(model);
    },
    setZoom(seconds) {
      zoom = seconds;
      draw(model);
    },
  };
}
