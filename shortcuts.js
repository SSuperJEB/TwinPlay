// KEYBOARD SHORTCUTS: the keys that work in TwinPlay and, while synced, in video tabs.
// The "from any app" shortcut belongs to the browser and is changed in its settings.

const ACTIONS = [
  ['toggle', 'Play or pause all', 'Space', 'Space'],
  ['back', 'Back 10 seconds', 'ArrowLeft', '←'],
  ['forward', 'Forward 10 seconds', 'ArrowRight', '→'],
  ['earlier', 'Nudge 0.1 s earlier', 'BracketLeft', '['],
  ['later', 'Nudge 0.1 s later', 'BracketRight', ']'],
  ['swap', 'Swap volume', 'KeyV', 'V'],
  ['tap', 'Tap, during Tap to sync (TwinPlay window only)', 'KeyT', 'T'],
];

// Tab, Enter and Escape stay free, so the window can always be used by keyboard.
const ALLOWED = /^(Key[A-Z]|Digit\d|Numpad(?!Enter)\w+|Arrow\w+|Bracket\w+|Space|Semicolon|Quote|Comma|Period|Slash|Backslash|Minus|Equal|Backquote|Home|End|PageUp|PageDown|Insert|Delete)$/;

const defaults = () => Object.fromEntries(ACTIONS.map(([id, , code, label]) => [id, { code, label }]));

function labelFor({ code, key }) {
  const named = { Space: 'Space', ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓' };
  if (named[code]) return named[code];
  const label = key.length === 1 ? key.toUpperCase() : key;
  return code.startsWith('Numpad') ? `Num ${label}` : label;
}

export function createShortcuts({ list, reset, onChange, onMessage }) {
  let keys = defaults();
  let recording = null; // the action waiting for its new key
  let swallow = null;   // its key-up, which must not "click" anything
  let changed = false;

  const codes = () => Object.fromEntries(ACTIONS.map(([id]) => [keys[id].code, id]));

  function render() {
    list.replaceChildren(...ACTIONS.map(([id, name]) => {
      const row = document.createElement('li');
      const text = document.createElement('span');
      const button = document.createElement('button');
      text.textContent = name;
      button.type = 'button';
      button.dataset.action = id;
      button.textContent = recording === id ? 'Press a key…' : keys[id].label;
      button.setAttribute('aria-label', `${name}: ${keys[id].label}. Change`);
      button.onclick = () => {
        recording = id;
        render();
        list.querySelector(`[data-action=${id}]`).focus();
      };
      button.onblur = () => {
        // Rebuilding the list also blurs, so only cancel when focus really left.
        setTimeout(() => {
          if (recording === id && document.activeElement?.dataset.action !== id) {
            recording = null;
            render();
          }
        });
      };
      row.append(text, button);
      return row;
    }));
  }

  function apply() {
    render();
    onChange();
  }

  function store() {
    changed = true;
    chrome.storage.local.set({ shortcuts: keys })
      .catch((error) => onMessage(`Couldn’t save that shortcut: ${error.message}`));
  }

  // Registered before the window's other key handlers, so a key being chosen does nothing else.
  window.addEventListener('keydown', (event) => {
    if (!recording) return;
    if (event.code === 'Tab') return;
    if (['Shift', 'Control', 'Alt', 'Meta'].includes(event.key)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    swallow = event.code;
    const id = recording;
    if (event.code === 'Escape') {
      recording = null;
      render();
      return;
    }
    if (event.ctrlKey || event.altKey || event.metaKey || !ALLOWED.test(event.code)) {
      onMessage('Use a single key such as a letter, number, Space or arrow. Escape cancels.');
      return;
    }
    const other = ACTIONS.find(([action]) => action !== id && keys[action].code === event.code);
    const label = labelFor(event);
    let message = `Shortcut set to ${label}.`;
    if (other) {
      // Two actions can't share a key, so they trade.
      keys[other[0]] = keys[id];
      message = `${label} was “${other[1]}”, which now uses ${keys[id].label}.`;
    }
    keys[id] = { code: event.code, label };
    recording = null;
    document.activeElement?.blur();
    store();
    apply();
    onMessage(message);
  }, true);

  window.addEventListener('keyup', (event) => {
    if (event.code !== swallow) return;
    swallow = null;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);

  reset.onclick = () => {
    keys = defaults();
    recording = null;
    store();
    apply();
    onMessage('Shortcuts are back to the defaults.');
  };

  chrome.storage.local.get('shortcuts').then(({ shortcuts }) => {
    if (changed || !shortcuts) return;
    const loaded = defaults();
    for (const [id] of ACTIONS) {
      const saved = shortcuts[id];
      if (ALLOWED.test(saved?.code) && typeof saved.label === 'string') loaded[id] = saved;
    }
    if (new Set(Object.values(loaded).map((key) => key.code)).size !== ACTIONS.length) return;
    keys = loaded;
    apply();
  }).catch((error) => onMessage(`Couldn’t load your shortcuts: ${error.message}`));

  render();

  return {
    actionFor: (code) => codes()[code],
    label: (id) => keys[id].label,
    // For video tabs. Tap to sync only works in the TwinPlay window.
    forTabs: () => Object.fromEntries(Object.entries(codes()).filter(([, id]) => id !== 'tap')),
  };
}
