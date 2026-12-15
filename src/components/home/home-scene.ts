import * as THREE from "three";
import gsap from "gsap";
import { GLStage, loadTexture } from "@/lib/gl/stage";
import { createNoiseTexture } from "@/lib/gl/noise";
import { homeEffectFrag, homePlaneFrag, homePlaneVert } from "@/lib/gl/shaders";
import { imageUrl, type Category, type Photo } from "@/lib/photos";
import type { Scroller } from "@/lib/scroll";

export interface HomeSlot {
  /** The `.gl-img` element the mesh follows. */
  el: HTMLElement;
  photo: Photo;
  category: Category;
  /** 0..4 position inside its column; 2 is the large "hero" slot. */
  index: number;
  /** Section (0..5) and column (0..11, DOM order) this slot belongs to. */
  section: number;
  column: number;
  /** Natural slot size in px (geometry size; transforms scale from this). */
  baseW: number;
  baseH: number;
}

interface Entry extends HomeSlot {
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
  loaded: boolean;
  rect: DOMRect | null;
}

/** How far each row moves per unit of scroll power, in grid units (top to bottom). */
const SQUEEZE = [2, 1, 0, -1, -2];

/** Width of one CSS `--grid` unit in px. */
function measureGrid(parent: HTMLElement) {
  const probe = document.createElement("div");
  probe.style.cssText = "position:absolute;visibility:hidden;pointer-events:none;width:var(--grid);height:0";
  parent.appendChild(probe);
  const px = probe.offsetWidth;
  probe.remove();
  return px;
}

const placeholder = () => {
  const t = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1, THREE.RGBAFormat);
  t.needsUpdate = true;
  return t;
};

/**
 * WebGL layer of the home page. Every `.gl-img` slot in the DOM gets a plane;
 * GSAP animates the DOM (sizes / offsets), and each frame the planes copy the
 * element rectangles. This is the same technique the original site uses.
 */
export class HomeScene {
  readonly stage: GLStage;
  readonly params = { mode: 0, modeChangePow: 0 };

  scroller: Scroller | null = null;
  hovered: Category | null = null;
  scrollCategory: Category = "lifestyle";
  onCategoryChange?: (category: Category) => void;
  /** Set while the intro/splash plays so clicks and hover are ignored. */
  locked = true;

  /** Updated by the strip each frame; hidden sections are not measured or drawn. */
  sectionVisible: boolean[] = [];

  private entries: Entry[] = [];
  private gridPx = 0;
  private noise: THREE.DataTexture;
  private current: Category | null = null;
  private time = 0;
  private mobile: boolean;
  private shownMeshes: THREE.Mesh[] = [];

  constructor(
    container: HTMLElement,
    slots: HomeSlot[],
    mobile: boolean,
  ) {
    this.mobile = mobile;
    this.noise = createNoiseTexture();
    this.gridPx = measureGrid(container);

    this.stage = new GLStage(container, {
      uniforms: {
        tDiffuse: { value: null },
        u_type: { value: 1 },
        uMouse: { value: new THREE.Vector2(-10, -10) },
        resolution: { value: new THREE.Vector2(1, window.innerHeight / window.innerWidth) },
        scroll_pow: { value: 0 },
        modeChangePow: { value: 0 },
        mode: { value: 0 },
        device: { value: mobile ? 0.5 : 0 },
      },
      fragmentShader: homeEffectFrag,
    });

    const dpr = this.stage.pixelRatio;
    const empty = placeholder();

    this.entries = slots.map((slot) => {
      const geometry = new THREE.PlaneGeometry(slot.baseW, slot.baseH, 36, 36);
      const material = new THREE.ShaderMaterial({
        side: THREE.DoubleSide,
        transparent: true,
        vertexShader: homePlaneVert,
        fragmentShader: homePlaneFrag,
        uniforms: {
          noise: { value: this.noise },
          tA: { value: empty },
          hoverN: { value: 0 },
          f_type: { value: 1 },
          u_isHovered: { value: false },
          vUvScale: { value: new THREE.Vector2(1, 1) },
          opacityN: { value: 0.2 },
          scrollPow: { value: 0 },
          u_time: { value: 0 },
          uMouse: { value: new THREE.Vector2(-10, -10) },
          radius: { value: 0.001 },
          u_res: { value: new THREE.Vector2(window.innerWidth * dpr, window.innerHeight * dpr) },
          mode: { value: 0 },
          u_type: { value: 1 },
          pw: { value: 0 },
        },
      });
      const mesh = new THREE.Mesh(geometry, material);
      mesh.visible = false;
      this.stage.scene.add(mesh);
      return { ...slot, mesh, material, loaded: false, rect: null };
    });

    this.stage.onTick = this.tick;
    this.stage.needsEffect = () =>
      this.mobile ||
      this.params.mode > 0.001 ||
      this.params.modeChangePow > 0.001 ||
      (this.scroller?.power.p1 ?? 0) > 0.001;
    this.stage.onResizeCallback = this.onResize;
    window.addEventListener("pointermove", this.onPointerMove, { passive: true });
  }

  /** Loads a texture per slot. Resolves when everything settled. */
  load(onProgress: (done: number, total: number) => void): Promise<void> {
    let done = 0;
    const total = this.entries.length;
    const jobs = this.entries.map(async (entry) => {
      try {
        const texture = await loadTexture(imageUrl(entry.photo.src, 384));
        await this.stage.prepare(texture);
        entry.material.uniforms.tA.value = texture;
        entry.loaded = true;
      } catch {
        /* a missing image just leaves its slot empty */
      } finally {
        done += 1;
        onProgress(done, total);
      }
    });
    return Promise.all(jobs).then(() => undefined);
  }

  /**
   * Swap the big "hero" slots for sharp textures. Only the columns that become
   * full-bleed in Full mode need it. Each texture is decoded and uploaded
   * before it replaces the small one, so nothing stalls while scrolling.
   */
  upgradeHeroes() {
    const width = this.mobile ? 1080 : 1920; // 1920 = the original file
    this.entries
      .filter((e) => e.index === 2 && e.column % 4 === 0)
      .forEach(async (entry) => {
        try {
          const texture = await loadTexture(imageUrl(entry.photo.src, width));
          await this.stage.prepare(texture);
          const old = entry.material.uniforms.tA.value as THREE.Texture;
          entry.material.uniforms.tA.value = texture;
          old.dispose();
        } catch {
          /* keep the small one */
        }
      });
  }

  // -- per frame -----------------------------------------------------------

  private tick = (stage: GLStage) => {
    this.time += 1e-4;
    const scroller = this.scroller;
    const p1 = scroller?.power.p1 ?? 0;
    const p2 = scroller?.power.p2 ?? 0;
    const pm = scroller?.dir === "up" ? -0.1 : 0.1;
    const { mode, modeChangePow } = this.params;

    const fx = stage.uniforms;
    fx.scroll_pow.value = p1;
    fx.modeChangePow.value = modeChangePow;
    fx.mode.value = mode;
    if (!this.mobile) {
      (fx.uMouse.value as THREE.Vector2).set(stage.mouse.cursor.ax, stage.mouse.cursor.ay);
    }

    this.sync(stage, p1, p2 * pm, mode);
    this.updateCategory();
  };

  private sync(stage: GLStage, scrollPow: number, pw: number, mode: number) {
    const canvasRect = stage.canvas.getBoundingClientRect();
    const W = stage.width;
    const H = stage.height;
    const margin = 120;
    const shown: THREE.Mesh[] = [];

    let nearest = Infinity;
    const squeeze = this.gridPx * scrollPow * (1 - mode);
    for (const entry of this.entries) {
      if (this.sectionVisible[entry.section] === false) {
        entry.mesh.visible = false;
        entry.rect = null;
        continue;
      }
      const r = entry.el.getBoundingClientRect();
      entry.rect = r;
      const left = r.left - canvasRect.left;
      const top = r.top - canvasRect.top;
      const onScreen =
        entry.loaded &&
        r.width > 1 &&
        r.height > 1 &&
        left + r.width > -margin &&
        left < W + margin &&
        top + r.height > -margin &&
        top < H + margin;

      entry.mesh.visible = onScreen;
      if (entry.index === 2 && r.width > 1) {
        const dist = Math.abs(left + r.width / 2 - W / 2);
        if (dist < nearest) {
          nearest = dist;
          this.scrollCategory = entry.category;
        }
      }
      if (!onScreen) continue;
      shown.push(entry.mesh);

      const u = entry.material.uniforms;
      // columns squeeze together with scroll speed in grid mode
      const offset = squeeze * SQUEEZE[entry.index];
      entry.mesh.position.set(left + r.width / 2 - W / 2, H / 2 - (top + r.height / 2) - offset, 0);
      entry.mesh.scale.set(r.width / entry.baseW, r.height / entry.baseH, 1);

      // object-fit: cover, done in UV space
      const elementAspect = r.width / r.height;
      const imageAspect = entry.photo.width / entry.photo.height;
      (u.vUvScale.value as THREE.Vector2).set(
        elementAspect > imageAspect ? 1 : elementAspect / imageAspect,
        elementAspect > imageAspect ? imageAspect / elementAspect : 1,
      );
      u.u_time.value = this.time;
      u.scrollPow.value = scrollPow;
      u.pw.value = pw;
      u.mode.value = mode;
      if (!this.mobile) {
        (u.uMouse.value as THREE.Vector2).set(stage.mouse.cursor.ax, stage.mouse.cursor.ay);
      }
    }
    this.shownMeshes = shown;
  }

  private updateCategory() {
    const next = this.hovered ?? this.scrollCategory;
    if (next === this.current) return;
    this.current = next;
    for (const entry of this.entries) {
      gsap.to(entry.material.uniforms.hoverN, {
        value: entry.category === next ? 1 : 0,
        duration: 1,
        ease: "power2.out",
        overwrite: true,
      });
    }
    this.onCategoryChange?.(next);
  }

  // -- interaction ---------------------------------------------------------

  private categoryAtPointer(): Category | null {
    const hit = this.stage.pick(this.shownMeshes)[0];
    if (!hit) return null;
    return this.entries.find((e) => e.mesh === hit.object)?.category ?? null;
  }

  private onPointerMove = () => {
    if (this.mobile || this.locked) return;
    if (this.scroller?.dragging) return;
    if ((this.scroller?.power.p0 ?? 0) > 0.04) {
      this.setHovered(null);
      return;
    }
    this.setHovered(this.categoryAtPointer());
  };

  private setHovered(category: Category | null) {
    if (category === this.hovered) return;
    this.hovered = category;
    document.documentElement.classList.toggle("c-cursor", category !== null);
  }

  /** Category under the pointer right now (used for click-through). */
  pickCategory(): Category | null {
    return this.categoryAtPointer();
  }

  private onResize = (stage: GLStage) => {
    this.gridPx = measureGrid(stage.canvas.parentElement ?? document.body);
    const dpr = stage.pixelRatio;
    for (const entry of this.entries) {
      (entry.material.uniforms.u_res.value as THREE.Vector2).set(stage.width * dpr, stage.height * dpr);
    }
    (stage.uniforms.resolution.value as THREE.Vector2).set(1, stage.height / stage.width);
  };

  destroy() {
    window.removeEventListener("pointermove", this.onPointerMove);
    document.documentElement.classList.remove("c-cursor");
    gsap.killTweensOf(this.entries.map((e) => e.material.uniforms.hoverN));
    this.stage.destroy();
  }
}
