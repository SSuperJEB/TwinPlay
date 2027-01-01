// Decorative background only; it never receives pointer events.
function startLattice() {
  const canvas = document.getElementById('backgroundLattice');
  const gl = canvas.getContext('webgl', {
    alpha: true, antialias: false, premultipliedAlpha: false,
    preserveDrawingBuffer: true, powerPreference: 'low-power',
  });
  if (!gl) {
    console.warn('TwinPlay background effect is unavailable; the rest of the app still works.');
    return;
  }

  function shader(type, source) {
    const result = gl.createShader(type);
    if (!result) {
      console.warn('TwinPlay background effect could not allocate a shader.');
      return null;
    }
    gl.shaderSource(result, source);
    gl.compileShader(result);
    if (gl.getShaderParameter(result, gl.COMPILE_STATUS)) return result;
    console.warn('TwinPlay background effect could not start:', gl.getShaderInfoLog(result));
    gl.deleteShader(result);
    return null;
  }

  const vertex = shader(gl.VERTEX_SHADER, `
    attribute vec2 position;
    void main() { gl_Position = vec4(position, 0.0, 1.0); }
  `);
  const fragment = shader(gl.FRAGMENT_SHADER, `
    precision mediump float;
    uniform vec2 pointer;
    uniform float cell;
    uniform float strength;
    uniform float ink;
    uniform float opacity;
    void main() {
      vec2 delta = (gl_FragCoord.xy - pointer) / cell;
      vec2 p = gl_FragCoord.xy / cell + delta * exp(-dot(delta, delta) * 0.18) * 0.4 * strength;
      vec3 grid = abs(fract(vec3(p.x, 0.5 * p.x + 0.8660254 * p.y,
        0.5 * p.x - 0.8660254 * p.y) + 0.5) - 0.5);
      float distanceToLine = min(grid.x, min(grid.y, grid.z));
      float line = 1.0 - smoothstep(0.5 / cell, 1.6 / cell, distanceToLine);
      gl_FragColor = vec4(vec3(ink), line * opacity);
    }
  `);
  if (!vertex || !fragment) return;
  const program = gl.createProgram();
  if (!program) {
    console.warn('TwinPlay background effect could not allocate a program.');
    return;
  }
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.warn('TwinPlay background effect could not start:', gl.getProgramInfoLog(program));
    return;
  }
  gl.useProgram(program);
  const buffer = gl.createBuffer();
  if (!buffer) {
    console.warn('TwinPlay background effect could not allocate a buffer.');
    return;
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, 'position');
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
  const uniforms = Object.fromEntries(['pointer', 'cell', 'strength', 'ink', 'opacity']
    .map((name) => [name, gl.getUniformLocation(program, name)]));
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const current = { x: 0.5, y: 0.5, strength: 0 };
  const target = { ...current };
  let frame = 0;
  let lost = false;
  let enabled = false;

  function schedule() {
    if (enabled && !frame && !document.hidden && !lost) frame = requestAnimationFrame(render);
  }
  function render() {
    frame = 0;
    if (!enabled || document.hidden || lost) return;
    const scale = Math.min(1, 1280 / innerWidth, 800 / innerHeight);
    const width = Math.max(1, Math.round(innerWidth * scale));
    const height = Math.max(1, Math.round(innerHeight * scale));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
      gl.viewport(0, 0, width, height);
    }
    if (reduced.matches) {
      current.strength = 0;
    } else {
      current.x += (target.x - current.x) * 0.2;
      current.y += (target.y - current.y) * 0.2;
      current.strength += (target.strength - current.strength) * 0.2;
    }
    gl.uniform2f(uniforms.pointer, current.x * width, current.y * height);
    gl.uniform1f(uniforms.cell, 72 * scale);
    gl.uniform1f(uniforms.strength, current.strength);
    gl.uniform1f(uniforms.ink, document.documentElement.dataset.theme === 'light' ? 0 : 1);
    gl.uniform1f(uniforms.opacity, reduced.matches ? 0.025 : 0.06);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (!reduced.matches && (Math.abs(current.x - target.x) > 0.001
      || Math.abs(current.y - target.y) > 0.001
      || Math.abs(current.strength - target.strength) > 0.001)) schedule();
  }

  window.addEventListener('pointermove', (event) => {
    if (!enabled || reduced.matches) return;
    target.x = event.clientX / innerWidth;
    target.y = 1 - event.clientY / innerHeight;
    target.strength = 1;
    schedule();
  }, { passive: true });
  document.addEventListener('pointerleave', () => { target.strength = 0; schedule(); });
  window.addEventListener('resize', schedule, { passive: true });
  reduced.addEventListener('change', schedule);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && frame) { cancelAnimationFrame(frame); frame = 0; }
    else schedule();
  });
  new MutationObserver(schedule).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  canvas.addEventListener('webglcontextlost', () => {
    lost = true;
    if (frame) cancelAnimationFrame(frame);
    console.warn('TwinPlay background effect stopped; playback is unaffected.');
    latticeControl.checked = false;
    latticeCanvas.hidden = true;
    latticeMessage.textContent = 'Background effect stopped. Reopen TwinPlay to try again.';
    latticeMessage.hidden = false;
  });
  return {
    setRunning(value) {
      if (value && lost) return false;
      enabled = value;
      if (!enabled && frame) { cancelAnimationFrame(frame); frame = 0; }
      if (enabled) schedule();
      return true;
    },
  };
}

const latticeControl = document.getElementById('latticeEnabled');
const latticeCanvas = document.getElementById('backgroundLattice');
const latticeMessage = document.getElementById('latticeMessage');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let latticeEngine = null;
let latticeChoice = false;
let latticeSave = Promise.resolve();

function setLattice(enabled) {
  if (enabled && !latticeEngine) latticeEngine = startLattice();
  const available = !enabled || (latticeEngine && latticeEngine.setRunning(true));
  if (!enabled && latticeEngine) latticeEngine.setRunning(false);
  latticeControl.checked = Boolean(enabled && available);
  latticeCanvas.hidden = !latticeControl.checked;
  latticeMessage.hidden = Boolean(available);
  latticeMessage.textContent = available ? '' : 'Background effect unavailable on this device.';
}

latticeControl.addEventListener('change', () => {
  latticeChoice = true;
  setLattice(latticeControl.checked);
  const choice = latticeControl.checked;
  latticeSave = latticeSave.then(() => chrome.storage.local.set({ latticeEnabled: choice }))
    .catch((error) => {
      console.warn('TwinPlay could not save the background setting:', error);
      latticeMessage.textContent = 'Couldn’t save the background setting.';
      latticeMessage.hidden = false;
    });
});
chrome.storage.local.get('latticeEnabled').then(({ latticeEnabled }) => {
  if (latticeChoice) return;
  latticeChoice = typeof latticeEnabled === 'boolean';
  setLattice(latticeChoice ? latticeEnabled : !reducedMotion.matches);
}).catch((error) => {
  console.warn('TwinPlay could not load the background setting:', error);
  if (latticeChoice) return;
  latticeMessage.textContent = 'Couldn’t load the background setting.';
  latticeMessage.hidden = false;
});
reducedMotion.addEventListener('change', () => {
  if (!latticeChoice) setLattice(!reducedMotion.matches);
});
