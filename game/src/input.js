// Keyboard and mouse input. Keys are read as actions each frame so a press is
// never lost between frames; the mouse aims the cannon arc on the water.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_CHART = 4;
export const ACTION_CREW = 8;
export const ACTION_BOARD = 16;
export const ACTION_TRADE = 32;
export const ACTION_REPAIR = 64;
export const ACTION_SURGE = 128;

const KEY_ACTIONS = {
  Space: ACTION_CONFIRM,
  Enter: ACTION_CONFIRM,
  KeyP: ACTION_PAUSE,
  Escape: ACTION_PAUSE,
  KeyM: ACTION_CHART,
  Tab: ACTION_CREW,
  KeyB: ACTION_BOARD,
  KeyE: ACTION_TRADE,
  KeyR: ACTION_REPAIR,
  KeyQ: ACTION_SURGE,
};

export function createInput(canvas) {
  const held = new Set();
  const pressed = new Set();
  const mouse = { x: 0, y: 0, down: false, clicked: false };
  let actions = 0;

  function keyOf(event) {
    return event.code;
  }

  window.addEventListener('keydown', (event) => {
    if (event.code === 'Tab') event.preventDefault();
    if (event.code === 'Space') event.preventDefault();
    if (!event.repeat) {
      held.add(event.code);
      pressed.add(event.code);
      if (KEY_ACTIONS[event.code]) actions |= KEY_ACTIONS[event.code];
    }
  });
  window.addEventListener('keyup', (event) => {
    held.delete(event.code);
  });
  canvas.addEventListener('mousemove', (event) => {
    const rect = canvas.getBoundingClientRect();
    mouse.x = ((event.clientX - rect.left) / rect.width) * canvas.width;
    mouse.y = ((event.clientY - rect.top) / rect.height) * canvas.height;
  });
  canvas.addEventListener('mousedown', (event) => {
    if (event.button === 0) {
      mouse.down = true;
      mouse.clicked = true;
    }
  });
  window.addEventListener('mouseup', () => {
    mouse.down = false;
  });

  return {
    mouse,
    isHeld(code) {
      return held.has(code);
    },
    wasPressed(code) {
      return pressed.has(code);
    },
    // Steer: -1 port (A / Left), +1 starboard (D / Right).
    helm() {
      let direction = 0;
      if (held.has('KeyA') || held.has('ArrowLeft')) direction -= 1;
      if (held.has('KeyD') || held.has('ArrowRight')) direction += 1;
      return direction;
    },
    // Sails: +1 up (W), -1 down (S), one step per press.
    sailStep() {
      if (pressed.has('KeyW') || pressed.has('ArrowUp')) return 1;
      if (pressed.has('KeyS') || pressed.has('ArrowDown')) return -1;
      return 0;
    },
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    endFrame() {
      pressed.clear();
      mouse.clicked = false;
    },
  };
}
