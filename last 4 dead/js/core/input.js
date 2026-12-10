export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.down = new Set();
    this.hit = new Set();
    this.up = new Set();
    this.dx = 0;
    this.dy = 0;
    this.wheel = 0;
    this.locked = false;
    this.enabled = true;
    this.sensitivity = 1;
    this.invertY = false;
    this.onLockChange = null;

    const typing = (e) => {
      const t = e.target;
      return t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
    };

    window.addEventListener('keydown', (e) => {
      if (typing(e)) return;
      if (['Space', 'Tab', 'ArrowUp', 'ArrowDown'].includes(e.code) && this.locked) e.preventDefault();
      if (e.code === 'Tab') e.preventDefault();
      if (e.repeat) return;
      this.down.add(e.code);
      this.hit.add(e.code);
    });
    window.addEventListener('keyup', (e) => {
      this.down.delete(e.code);
      this.up.add(e.code);
    });
    window.addEventListener('blur', () => {
      for (const c of this.down) this.up.add(c);
      this.down.clear();
    });
    canvas.addEventListener('mousedown', (e) => {
      const code = 'Mouse' + e.button;
      this.down.add(code);
      this.hit.add(code);
    });
    window.addEventListener('mouseup', (e) => {
      const code = 'Mouse' + e.button;
      if (this.down.has(code)) this.up.add(code);
      this.down.delete(code);
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('mousemove', (e) => {
      if (!this.locked) return;
      this.dx += e.movementX || 0;
      this.dy += e.movementY || 0;
    });
    window.addEventListener(
      'wheel',
      (e) => {
        if (!this.locked) return;
        this.wheel += Math.sign(e.deltaY);
      },
      { passive: true }
    );
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === canvas;
      if (!this.locked) {
        for (const c of this.down) this.up.add(c);
        this.down.clear();
      }
      if (this.onLockChange) this.onLockChange(this.locked);
    });
  }

  lock() {
    try {
      const p = this.canvas.requestPointerLock({ unadjustedMovement: true });
      if (p && p.catch) p.catch(() => {
        try { this.canvas.requestPointerLock(); } catch (e) {}
      });
    } catch (e) {
      try { this.canvas.requestPointerLock(); } catch (e2) {}
    }
  }

  unlock() {
    if (document.pointerLockElement) document.exitPointerLock();
  }

  isDown(code) {
    return this.enabled && this.down.has(code);
  }
  pressed(code) {
    return this.enabled && this.hit.has(code);
  }
  released(code) {
    return this.up.has(code);
  }

  consumeMouse() {
    const s = 0.0022 * this.sensitivity;
    const r = { x: this.dx * s, y: this.dy * s * (this.invertY ? -1 : 1) };
    this.dx = 0;
    this.dy = 0;
    return r;
  }

  consumeWheel() {
    const w = this.wheel;
    this.wheel = 0;
    return w;
  }

  endFrame() {
    this.hit.clear();
    this.up.clear();
  }
}
