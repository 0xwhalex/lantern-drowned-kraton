// input.js — keyboard and mouse. WASD/arrows walk, a click on a
// corridor pathfinds there, and single keys drive the screens:
// Enter confirms, B shop tools, F feats, H help, P pause, M mute.
export function createInput(canvas, hooks) {
  const keys = new Set();
  const state = { mouseX: 0, mouseY: 0 };

  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
    if (!e.repeat) hooks.onKey(k, e);
    keys.add(k);
  });
  window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  window.addEventListener('blur', () => keys.clear());

  function canvasPos(e) {
    const r = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * canvas.width,
      y: ((e.clientY - r.top) / r.height) * canvas.height,
    };
  }
  canvas.addEventListener('mousemove', (e) => {
    const p = canvasPos(e);
    state.mouseX = p.x;
    state.mouseY = p.y;
    hooks.onHover(p.x, p.y);
  });
  canvas.addEventListener('click', (e) => {
    const p = canvasPos(e);
    hooks.onClick(p.x, p.y);
  });

  return {
    state,
    axis() {
      let x = 0;
      let y = 0;
      if (keys.has('a') || keys.has('arrowleft')) x -= 1;
      if (keys.has('d') || keys.has('arrowright')) x += 1;
      if (keys.has('w') || keys.has('arrowup')) y -= 1;
      if (keys.has('s') || keys.has('arrowdown')) y += 1;
      return { x, y };
    },
  };
}
