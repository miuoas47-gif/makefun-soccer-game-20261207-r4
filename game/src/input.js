// Lantern League Soccer — keyboard and mouse input.
// One clear job: turn raw DOM events into the game's questions:
// which way is the player pushing, what was just pressed, where is the mouse.

export function createInput(canvas) {
  const keys = new Set();
  const pressed = new Set(); // keys pressed since the last poll
  const mouse = { x: 640, y: 360, down: false, clicked: false, movedAt: -10 };
  let now = 0;

  const KEYMAP = {
    ArrowUp: 'up', KeyW: 'up',
    ArrowDown: 'down', KeyS: 'down',
    ArrowLeft: 'left', KeyA: 'left',
    ArrowRight: 'right', KeyD: 'right',
    Space: 'shoot', KeyJ: 'shoot',
    KeyK: 'pass', KeyX: 'pass',
    ShiftLeft: 'sprint', ShiftRight: 'sprint', KeyL: 'sprint',
    KeyP: 'pause', Escape: 'pause',
    Enter: 'confirm', NumpadEnter: 'confirm',
    KeyM: 'mute', KeyR: 'restart', Tab: 'switch',
  };

  function canvasPos(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * 1280,
      y: ((event.clientY - rect.top) / rect.height) * 720,
    };
  }

  window.addEventListener('keydown', (event) => {
    const action = KEYMAP[event.code];
    if (!action) return;
    if (event.code === 'Tab' || event.code === 'Space' || event.code.startsWith('Arrow')) {
      event.preventDefault();
    }
    if (!event.repeat) {
      keys.add(action);
      pressed.add(action);
    }
  });
  window.addEventListener('keyup', (event) => {
    const action = KEYMAP[event.code];
    if (action) keys.delete(action);
  });
  window.addEventListener('blur', () => {
    keys.clear();
  });

  canvas.addEventListener('mousemove', (event) => {
    const p = canvasPos(event);
    mouse.x = p.x;
    mouse.y = p.y;
    mouse.movedAt = now;
  });
  canvas.addEventListener('mousedown', (event) => {
    const p = canvasPos(event);
    mouse.x = p.x;
    mouse.y = p.y;
    mouse.down = true;
    mouse.clicked = true;
    mouse.movedAt = now;
  });
  window.addEventListener('mouseup', () => {
    mouse.down = false;
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  return {
    mouse,
    isDown(action) {
      return keys.has(action);
    },
    // True once per physical press; callers poll this every frame.
    wasPressed(action) {
      return pressed.has(action);
    },
    moveAxis() {
      let x = 0;
      let y = 0;
      if (keys.has('left')) x -= 1;
      if (keys.has('right')) x += 1;
      if (keys.has('up')) y -= 1;
      if (keys.has('down')) y += 1;
      if (x !== 0 && y !== 0) {
        x *= Math.SQRT1_2;
        y *= Math.SQRT1_2;
      }
      return { x, y };
    },
    mouseFresh(clock) {
      // The mouse counts as the aim only if it moved in the last few seconds.
      return clock - mouse.movedAt < 4;
    },
    endFrame(clock) {
      now = clock;
      pressed.clear();
      mouse.clicked = false;
    },
  };
}
