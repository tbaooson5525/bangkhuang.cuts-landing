import * as THREE from "three";
import gsap from "gsap";
import { GLStage, loadTexture } from "@/lib/gl/stage";
import { createNoiseTexture } from "@/lib/gl/noise";
import { workEffectFrag, workPlaneFrag, workPlaneVert } from "@/lib/gl/shaders";
import { imageUrl, type Photo } from "@/lib/photos";

/** Plane size in px for a photo of the given aspect ratio (ported 1:1). */
export function planeSize(aspect: number, W: number, H: number, narrow: boolean): [number, number] {
  if (narrow) {
    const maxW = W - 40;
    if (W > H) {
      const e = 0.401041667 * W;
      const n = 0.94537037 * H;
      return aspect > 1 ? [e * aspect, e] : [n * aspect, n];
    }
    if (aspect > 1) return [maxW, maxW / aspect];
    const e = 0.53 * H;
    return [e * aspect, e];
  }
  const e = 0.401041667 * W;
  const n = 0.94537037 * H;
  if (aspect > 1) {
    let h = e;
    let w = h * aspect;
    if (h > H) {
      h = e * (H / W + 0.2);
      w = h * aspect;
    }
    return [w, h];
  }
  let h = n;
  let w = h * aspect;
  if (w > 0.8 * W) {
    h = 0.5 * n;
    w = h * aspect;
  }
  return [w, h];
}

/**
 * Shows one photo at a time on a single plane. Textures are streamed in for
 * the selected photo and its neighbours.
 */
export class WorkScene {
  readonly stage: GLStage;
  zoomed = false;

  private mesh: THREE.Mesh;
  private material: THREE.ShaderMaterial;
  private noise: THREE.DataTexture;
  private ready = new Map<number, THREE.Texture>();
  private inflight = new Map<number, Promise<THREE.Texture | null>>();
  private index = -1;
  private time = 0;
  private baseSize: [number, number] = [1, 1];
  private narrow: boolean;
  private shown = false;
  /** Position offset used by the mobile layout (image sits above the strip). */
  private offsetY = 0;
  private zoomTween: gsap.core.Tween | null = null;

  constructor(
    container: HTMLElement,
    private photos: Photo[],
    narrow: boolean,
    private onHover: (over: boolean) => void,
  ) {
    this.narrow = narrow;
    this.noise = createNoiseTexture();

    this.stage = new GLStage(container, {
      uniforms: {
        tDiffuse: { value: null },
        u_type: { value: 123 },
        zoomTransition: { value: 0 },
      },
      fragmentShader: workEffectFrag,
    });

    const dpr = this.stage.pixelRatio;
    this.material = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      transparent: true,
      vertexShader: workPlaneVert,
      fragmentShader: workPlaneFrag,
      uniforms: {
        noise: { value: this.noise },
        tA: { value: null },
        vUvScale: { value: new THREE.Vector2(1, 1) },
        f_type: { value: 4 },
        u_time: { value: 0 },
        u_res: { value: new THREE.Vector2(window.innerWidth * dpr, window.innerHeight * dpr) },
        radius: { value: 0.001 },
        u_mousePow: { value: 0 },
        ttP: { value: 0 },
        zoom: { value: 0 },
        device: { value: narrow ? 1 : 0 },
        u_type: { value: 2 },
        pw: { value: 0 },
        uMouse: { value: new THREE.Vector2(0.5, 0.5) },
      },
    });

    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 2, 2), this.material);
    this.mesh.visible = false;
    this.stage.scene.add(this.mesh);

    this.stage.onTick = this.tick;
    this.stage.needsEffect = (stage) => (stage.uniforms.zoomTransition.value as number) > 0.001;
    this.stage.onResizeCallback = this.onResize;
    window.addEventListener("pointermove", this.onPointerMove, { passive: true });
  }

  get canvas() {
    return this.stage.canvas;
  }

  // -- selection -------------------------------------------------------------

  /** Photos kept ready (decoded and uploaded to the GPU) around the selected one. */
  private static readonly AHEAD = 3;
  private static readonly BEHIND = 2;

  setIndex(index: number) {
    if (index === this.index || index < 0 || index >= this.photos.length) return;
    const direction = index >= this.index ? 1 : -1;
    this.index = index;
    void this.show(index);

    // Prepare the neighbours in the direction of travel first.
    const order: number[] = [];
    for (let i = 1; i <= WorkScene.AHEAD; i++) order.push(index + direction * i);
    for (let i = 1; i <= WorkScene.BEHIND; i++) order.push(index - direction * i);
    order.forEach((i) => void this.ensure(i));

    // Free GPU memory for photos that are now far away.
    const keep = WorkScene.AHEAD + 1;
    for (const [i, texture] of this.ready) {
      // never free the texture that is still on screen while the new one loads
      if (Math.abs(i - index) > keep && texture !== this.material.uniforms.tA.value) {
        texture.dispose();
        this.ready.delete(i);
      }
    }
  }

  /** Load, decode and upload photo `index`; resolves with a texture that is safe to draw. */
  private ensure(index: number): Promise<THREE.Texture | null> {
    if (index < 0 || index >= this.photos.length) return Promise.resolve(null);
    const hit = this.ready.get(index);
    if (hit) return Promise.resolve(hit);
    const running = this.inflight.get(index);
    if (running) return running;

    const job = loadTexture(imageUrl(this.photos[index].src, this.textureWidth(index)))
      .then(async (texture) => {
        await this.stage.prepare(texture);
        this.ready.set(index, texture);
        return texture;
      })
      .catch(() => null)
      .finally(() => this.inflight.delete(index));
    this.inflight.set(index, job);
    return job;
  }

  /**
   * Smallest optimizer width that still covers the drawn size at this device's
   * pixel ratio (a 1920px upload costs twice a 1200px one and is often wasted).
   */
  private textureWidth(index: number) {
    const photo = this.photos[index];
    const [w, h] = planeSize(photo.width / photo.height, this.stage.width, this.stage.height, this.narrow);
    // zoom scales the plane up to the viewport height / width
    const zoom = Math.max(this.stage.height / h, 1);
    const need = Math.min(w * zoom, this.stage.width * 1.2) * this.stage.pixelRatio;
    return need <= 1080 ? 1080 : 1920;
  }

  private async show(index: number) {
    const texture = await this.ensure(index);
    // the user may have scrolled on while this one was loading
    if (!texture || index !== this.index) return;

    this.material.uniforms.tA.value = texture;
    this.baseSize = planeSize(
      this.photos[index].width / this.photos[index].height,
      this.stage.width,
      this.stage.height,
      this.narrow,
    );
    this.applyScale();
    this.mesh.visible = this.shown;
    this.ready_?.();
  }

  /** Called when the first texture is on screen. */
  ready_?: () => void;

  /** Reveal / hide the plane (used for the entrance animation). */
  setShown(shown: boolean) {
    this.shown = shown;
    this.mesh.visible = shown && !!this.material.uniforms.tA.value;
  }

  private applyScale() {
    if (this.zoomed) return;
    this.mesh.scale.set(this.baseSize[0], this.baseSize[1], 1);
    this.updateOffset();
  }

  private updateOffset() {
    const landscapePhone = this.narrow && this.stage.width > this.stage.height;
    this.offsetY = this.narrow && !landscapePhone ? 80 : 0;
    if (!this.zoomed) this.mesh.position.y = this.offsetY;
  }

  // -- zoom --------------------------------------------------------------------

  toggleZoom() {
    return this.zoomed ? this.zoomOut() : this.zoomIn();
  }

  private zoomTarget() {
    const [w, h] = this.baseSize;
    const landscapePhone = this.narrow && this.stage.width > this.stage.height;
    return this.narrow && !landscapePhone ? this.stage.width / w : this.stage.height / h;
  }

  private zoomIn() {
    this.zoomed = true;
    const target = this.zoomTarget();
    const dur = 1;
    gsap.to(this.mesh.scale, { x: target * this.baseSize[0], y: target * this.baseSize[1], z: 1, duration: dur, ease: "expo.inOut" });
    gsap.to(this.mesh.position, { y: 0, duration: dur, ease: "expo.inOut" });
    gsap.to(this.material.uniforms.zoom, { value: 1, duration: 0.5 });
    gsap
      .timeline()
      .to(this.stage.uniforms.zoomTransition, { value: 1, duration: 0.5, ease: "power4.in" })
      .to(this.stage.uniforms.zoomTransition, { value: 0, duration: 0.5, ease: "power1.out" });
  }

  private zoomOut() {
    const dur = 0.4;
    gsap.to(this.mesh.scale, {
      x: this.baseSize[0],
      y: this.baseSize[1],
      duration: dur,
      ease: "expo.out",
    });
    gsap.to(this.mesh.position, { y: this.offsetY, duration: dur, ease: "expo.out" });
    gsap.fromTo(this.material.uniforms.zoom, { value: 1 }, { value: 0, duration: dur, ease: "expo.out" });
    setTimeout(() => (this.zoomed = false), dur * 1000);
  }

  // -- interaction -------------------------------------------------------------

  /** True when the pointer (NDC already stored in the mouse handler) is over the photo. */
  hit() {
    return this.stage.pick([this.mesh]).length > 0;
  }

  private onPointerMove = () => {
    if (this.narrow) return;
    this.onHover(this.hit());
  };

  private tick = (stage: GLStage) => {
    this.time += 1e-4;
    const u = this.material.uniforms;
    u.u_time.value = this.time;
    if (!this.narrow) {
      (u.uMouse.value as THREE.Vector2).set(stage.mouse.cursor.ax, stage.mouse.cursor.ay);
      u.u_mousePow.value = Math.max(stage.mouse.pow, 0.1);
    }
  };

  private onResize = (stage: GLStage) => {
    const dpr = stage.pixelRatio;
    (this.material.uniforms.u_res.value as THREE.Vector2).set(stage.width * dpr, stage.height * dpr);
    if (this.index >= 0) {
      this.baseSize = planeSize(
        this.photos[this.index].width / this.photos[this.index].height,
        stage.width,
        stage.height,
        this.narrow,
      );
      if (this.zoomed) {
        const t = this.zoomTarget();
        this.mesh.scale.set(t * this.baseSize[0], t * this.baseSize[1], 1);
      } else {
        this.applyScale();
      }
    }
  };

  destroy() {
    window.removeEventListener("pointermove", this.onPointerMove);
    this.zoomTween?.kill();
    gsap.killTweensOf([this.mesh.scale, this.mesh.position, this.material.uniforms.zoom]);
    this.ready.forEach((t) => t.dispose());
    this.ready.clear();
    this.stage.destroy();
  }
}
