// Keyboard and mouse: movement keys, one-shot actions, and the pointer.
// Actions are edge-triggered — takeActions() returns what was pressed since
// the last read, so holding a key never double-fires a plant or a build.
export const ACTION_INTERACT = 1;
export const ACTION_SWING = 2;
export const ACTION_EAT = 4;
export const ACTION_DRINK = 8;
export const ACTION_BUILD_MENU = 16;
export const ACTION_PAUSE = 32;
export const ACTION_CONFIRM = 64;

const KEY_ACTIONS = {
  KeyE: ACTION_INTERACT,
  Space: ACTION_SWING,
  KeyQ: ACTION_EAT,
  KeyR: ACTION_DRINK,
  KeyB: ACTION_BUILD_MENU,
  Escape: ACTION_PAUSE,
  Enter: ACTION_CONFIRM,
};

export function createInput(canvas) {
  const keys = new Set();
  let queued = 0;
  let pointer = { x: 0, y: 0, down: false, clicked: false };
  let buildChoice = 0; // 1-4 pick a recipe while the build menu is open

  function key(e) {
    return e.code;
  }

  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    keys.add(key(e));
    const action = KEY_ACTIONS[e.code];
    if (action) queued |= action;
    if (e.code.startsWith('Digit')) {
      const n = Number(e.code.slice(5));
      if (n >= 1 && n <= 4) buildChoice = n;
    }
  });
  window.addEventListener('keyup', (e) => keys.delete(key(e)));
  window.addEventListener('blur', () => keys.clear());

  function toLogical(e) {
    // The canvas fills the window; scale the pointer into the 1280x720
    // logical field the game simulates in.
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * 1280,
      y: ((e.clientY - rect.top) / rect.height) * 720,
    };
  }
  canvas.addEventListener('pointermove', (e) => {
    const p = toLogical(e);
    pointer.x = p.x;
    pointer.y = p.y;
  });
  canvas.addEventListener('pointerdown', (e) => {
    const p = toLogical(e);
    pointer.x = p.x;
    pointer.y = p.y;
    pointer.down = true;
    pointer.clicked = true;
  });
  window.addEventListener('pointerup', () => { pointer.down = false; });

  return {
    /** Held movement: -1/0/1 on each axis, from WASD or the arrow keys. */
    move() {
      let x = 0;
      let y = 0;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) x -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1;
      if (keys.has('KeyW') || keys.has('ArrowUp')) y -= 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) y += 1;
      return { x, y };
    },
    takeActions() {
      const out = queued;
      queued = 0;
      return out;
    },
    takeBuildChoice() {
      const out = buildChoice;
      buildChoice = 0;
      return out;
    },
    takeClick() {
      const out = pointer.clicked;
      pointer.clicked = false;
      return out ? { x: pointer.x, y: pointer.y } : null;
    },
    pointer() {
      return pointer;
    },
  };
}
