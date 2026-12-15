import gsap from "gsap";

export interface ScrollerOptions {
  axis: "x" | "y";
  /** Pixels travelled per wheel notch (120 delta units). */
  speed?: number;
  /** Easing factor per 1/60 s (the original site uses 0.125). */
  ease?: number;
  /** Infinite strips never clamp and use a single easing stage. */
  infinite?: boolean;
  /** Maximum scroll value for finite scrollers. */
  getMax?: () => number;
  /** Enable mouse / touch dragging. */
  drag?: boolean;
  /** Multiplier applied to drag distance (original: 1.8). */
  dragRatio?: number;
  /** Arrow keys + space. */
  keys?: boolean;
  onUpdate?: (scroller: Scroller) => void;
}

/**
 * Smooth scroller ported from the original site's `jsScroll`, with the same
 * constants (ease .125, touch ratio 1.8, power tweens .9s / 1s), plus:
 *  - frame-rate independent easing, so 60 / 90 / 120 Hz screens feel the same
 *    and a dropped frame is compensated instead of showing as a hitch;
 *  - it runs before the WebGL render in the same ticker pass, so the picture
 *    always uses this frame's scroll position, not the previous one.
 *
 * Like the original: infinite strips ease once (value chases the target),
 * finite pages ease twice (target -> delta2 -> value).
 *
 * `power` says how hard the user is wheel-scrolling (shaders use it):
 *   p0 = instant, p1 = settles in 0.9 s, p2 = settles in 1 s.
 * Like the original it is only driven by the wheel, not by dragging.
 */
export class Scroller {
  /** Target position. */
  delta1 = 0;
  private delta2 = 0;
  /** Eased position that is actually rendered. */
  value = 0;
  dir: "up" | "down" = "down";
  /** True when `value` changed during the last tick. */
  moved = true;

  power = { p0: 0, p1: 0, p2: 0 };
  dragging = false;
  stopped = false;
  /** True while dragging and for 200 ms afterwards (to suppress clicks). */
  justDragged = false;

  private readonly speed: number;
  private readonly ease: number;
  private powerDelta = 0;
  private history: number[] = [];
  private completeTimer: ReturnType<typeof setTimeout> | undefined;
  private dragEndTimer: ReturnType<typeof setTimeout> | undefined;
  private tween: gsap.core.Tween | null = null;
  private powerTweens: gsap.core.Tween[] = [];
  private touch = { active: false, startX: 0, startY: 0, startDelta: 0 };
  private last = Number.NaN;

  constructor(private opts: ScrollerOptions) {
    const base = opts.speed ?? 80;
    this.speed = opts.axis === "y" ? base * (window.innerHeight / window.innerWidth) : base;
    this.ease = opts.ease ?? 0.125;

    window.addEventListener("wheel", this.onWheel, { passive: true });
    if (opts.drag) {
      window.addEventListener("touchstart", this.onTouchStart, { passive: true });
      window.addEventListener("touchmove", this.onTouchMove, { passive: true });
      window.addEventListener("touchend", this.onTouchEnd);
      window.addEventListener("touchcancel", this.onTouchEnd);
      window.addEventListener("mousedown", this.onTouchStart);
      window.addEventListener("mousemove", this.onTouchMove);
      window.addEventListener("mouseup", this.onTouchEnd);
      document.addEventListener("mouseleave", this.onTouchEnd);
    }
    if (opts.keys) window.addEventListener("keydown", this.onKey);
    // prioritize: scroll position is settled before any WebGL tick reads it
    gsap.ticker.add(this.tick, false, true);
  }

  private clamp(v: number) {
    if (this.opts.infinite) return v;
    const max = Math.max(this.opts.getMax?.() ?? 0, 0);
    return Math.min(Math.max(v, 0), max);
  }

  private tick = () => {
    // 1 at 60 fps, 0.5 at 120 fps, 2 after a dropped frame (capped)
    const ratio = Math.min(gsap.ticker.deltaRatio(60), 4);
    const k = 1 - Math.pow(1 - this.ease, ratio);

    this.delta1 = this.clamp(this.delta1);
    if (this.opts.infinite) {
      this.delta2 = this.delta1;
      this.value += (this.delta1 - this.value) * k;
    } else {
      this.delta2 += (this.delta1 - this.delta2) * k;
      this.value += (this.delta2 - this.value) * k;
    }
    if (Math.abs(this.delta2 - this.delta1) < 0.01) this.delta2 = this.delta1;
    if (Math.abs(this.value - this.delta2) < 0.01) this.value = this.delta2;

    this.moved = this.value !== this.last;
    this.last = this.value;
    this.opts.onUpdate?.(this);
  };

  private killTween() {
    this.tween?.kill();
    this.tween = null;
  }

  private noteWheel(magnitude: number) {
    this.powerDelta += magnitude;
    if (this.history.length > 2) {
      this.history.shift();
      this.history.push(this.powerDelta);
      this.power.p0 = Math.min(Math.abs(this.history[0] - this.history[2]), 3) / 3;
      this.powerTweens.forEach((t) => t.kill());
      this.powerTweens = [
        gsap.to(this.power, { p1: this.power.p0, duration: 0.9, ease: "power1.out" }),
        gsap.to(this.power, { p2: this.power.p0, duration: 1, ease: "power1.out" }),
      ];
    } else {
      this.history.push(this.powerDelta);
    }
  }

  private settle() {
    this.power.p0 = 0;
    this.powerTweens.forEach((t) => t.kill());
    this.powerTweens = [
      gsap.to(this.power, { p1: 0, duration: 0.9, ease: "power1.out" }),
      gsap.to(this.power, { p2: 0, duration: 1, ease: "power1.out" }),
    ];
  }

  private onWheel = (e: WheelEvent) => {
    if (this.stopped) return;
    this.killTween();
    const unit = e.deltaMode === 1 ? 40 : 1;
    const d = ((e.deltaX + e.deltaY) * unit) / 120;
    if (d === 0) return;
    this.delta1 += d * this.speed;
    this.dir = d > 0 ? "down" : "up";
    this.noteWheel(Math.abs(d));
    clearTimeout(this.completeTimer);
    this.completeTimer = setTimeout(() => this.settle(), 30);
  };

  private onKey = (e: KeyboardEvent) => {
    if (this.stopped) return;
    const page = this.opts.axis === "x" ? window.innerWidth : window.innerHeight;
    let step = 0;
    if (e.code === "ArrowRight" || e.code === "ArrowDown") step = 40;
    else if (e.code === "ArrowLeft" || e.code === "ArrowUp") step = -40;
    else if (e.code === "Space") step = page;
    if (!step) return;
    this.killTween();
    this.delta1 += step;
    this.dir = step > 0 ? "down" : "up";
  };

  private pointer(e: MouseEvent | TouchEvent) {
    if ("touches" in e && e.touches.length) {
      return { x: e.touches[0].clientX, y: e.touches[0].clientY };
    }
    const m = e as MouseEvent;
    return { x: m.clientX, y: m.clientY };
  }

  private onTouchStart = (e: MouseEvent | TouchEvent) => {
    if (this.stopped) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest("button, input, label")) return;
    this.killTween();
    const p = this.pointer(e);
    this.touch = { active: true, startX: p.x, startY: p.y, startDelta: this.delta1 };
  };

  private onTouchMove = (e: MouseEvent | TouchEvent) => {
    if (!this.touch.active || this.stopped) return;
    const p = this.pointer(e);
    // finger direction: dragging left/up moves the content forward
    const dist = this.opts.axis === "x" ? this.touch.startX - p.x : this.touch.startY - p.y;
    if (!this.dragging && Math.abs(dist) < 4) return;

    if (!this.dragging) {
      this.dragging = true;
      this.justDragged = true;
      clearTimeout(this.dragEndTimer);
      document.documentElement.classList.add("is-dragging");
    }
    const next = this.touch.startDelta + dist * (this.opts.dragRatio ?? 1.8);
    this.dir = next > this.delta1 ? "down" : next < this.delta1 ? "up" : this.dir;
    this.delta1 = next;
  };

  private onTouchEnd = () => {
    if (!this.touch.active) return;
    this.touch.active = false;
    if (this.dragging) {
      this.dragging = false;
      document.documentElement.classList.remove("is-dragging");
      this.dragEndTimer = setTimeout(() => {
        this.justDragged = false;
      }, 200);
    }
  };

  /** Glide to `value` (animates the target, the eased value follows). */
  scrollTo(value: number, duration = 1.5, ease = "power2.out", delay = 0) {
    this.killTween();
    this.tween = gsap.to(this, { delta1: value, duration, ease, delay });
  }

  /** Move the target to `value`; the eased value catches up. */
  setTo(value: number) {
    this.killTween();
    this.delta1 = this.clamp(value);
  }

  /** Jump without easing. */
  jumpTo(value: number) {
    this.killTween();
    this.delta1 = this.delta2 = this.value = this.clamp(value);
  }

  stop() {
    this.stopped = true;
  }

  start() {
    this.stopped = false;
  }

  destroy() {
    this.killTween();
    this.powerTweens.forEach((t) => t.kill());
    clearTimeout(this.completeTimer);
    clearTimeout(this.dragEndTimer);
    gsap.ticker.remove(this.tick);
    window.removeEventListener("wheel", this.onWheel);
    window.removeEventListener("touchstart", this.onTouchStart);
    window.removeEventListener("touchmove", this.onTouchMove);
    window.removeEventListener("touchend", this.onTouchEnd);
    window.removeEventListener("touchcancel", this.onTouchEnd);
    window.removeEventListener("mousedown", this.onTouchStart);
    window.removeEventListener("mousemove", this.onTouchMove);
    window.removeEventListener("mouseup", this.onTouchEnd);
    document.removeEventListener("mouseleave", this.onTouchEnd);
    window.removeEventListener("keydown", this.onKey);
    document.documentElement.classList.remove("is-dragging");
  }
}
