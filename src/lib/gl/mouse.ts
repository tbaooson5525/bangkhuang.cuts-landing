/**
 * Smoothed pointer tracking, ported from the original `Rl` class.
 *  - mouse.x/y   : NDC (-1..1), used for raycasting
 *  - cursor.x/y  : 0..1 (y up), used as the shader `uMouse`
 *  - ax/ay       : eased copies of the above
 *  - pow         : eased pointer speed (0..1)
 */
export class MouseHandler {
  mouse = { x: 0, y: 0, ax: 0, ay: 0, ease: 0.05 };
  cursor = { x: 0, y: 0, ax: 0, ay: 0, ease: 0.1 };
  pow = 0;

  private powEase = 0.1;
  private lastX = 0;
  private lastY = 0;
  private lastTime = performance.now();

  constructor() {
    window.addEventListener("pointermove", this.onMove, { passive: true });
  }

  private onMove = (e: PointerEvent) => {
    this.mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
    this.mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
    this.cursor.x = e.clientX / window.innerWidth;
    this.cursor.y = 1 - e.clientY / window.innerHeight;
  };

  update() {
    const { mouse, cursor } = this;
    mouse.ax += (mouse.x - mouse.ax) * mouse.ease;
    mouse.ay += (mouse.y - mouse.ay) * mouse.ease;
    cursor.ax += (cursor.x - cursor.ax) * cursor.ease;
    cursor.ay += (cursor.y - cursor.ay) * cursor.ease;

    const now = performance.now();
    const dt = Math.max((now - this.lastTime) / 1000, 1e-4);
    const dx = mouse.x - this.lastX;
    const dy = mouse.y - this.lastY;
    const speed = Math.sqrt(dx * dx + dy * dy) / dt;
    const target = Math.min(Math.pow(speed, 0.5), 1);
    this.pow += (target - this.pow) * this.powEase;
    this.lastX = mouse.x;
    this.lastY = mouse.y;
    this.lastTime = now;
  }

  destroy() {
    window.removeEventListener("pointermove", this.onMove);
  }
}
