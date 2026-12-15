import * as THREE from "three";
import { GLStage, loadTexture } from "@/lib/gl/stage";
import { createNoiseTexture } from "@/lib/gl/noise";
import { aboutEffectFrag, aboutPlaneFrag, aboutPlaneVert } from "@/lib/gl/shaders";
import { imageUrl } from "@/lib/photos";

const PORTRAIT_SRC = "/assets/img/portrait/portrait.jpg";
const PORTRAIT_ASPECT = 2400 / 2500;

/** The portrait on the About page, drawn on a plane that follows a DOM box. */
export class AboutScene {
  readonly stage: GLStage;
  /** Noise-reveal progress 0..1 (animated on entrance). */
  readonly reveal = { value: 0 };

  private mesh: THREE.Mesh;
  private material: THREE.ShaderMaterial;
  private noise: THREE.DataTexture;
  private time = 0;
  private narrow: boolean;

  constructor(
    container: HTMLElement,
    private target: HTMLElement,
    narrow: boolean,
  ) {
    this.narrow = narrow;
    this.noise = createNoiseTexture();

    this.stage = new GLStage(container, {
      uniforms: {
        tDiffuse: { value: null },
        uMouse: { value: new THREE.Vector2(-10, -10) },
        resolution: { value: new THREE.Vector2(1, window.innerHeight / window.innerWidth) },
        u_type: { value: 123 },
        device: { value: narrow ? 1 : 0 },
      },
      fragmentShader: aboutEffectFrag,
    });

    const rect = target.getBoundingClientRect();
    const dpr = this.stage.pixelRatio;
    this.material = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      transparent: true,
      vertexShader: aboutPlaneVert,
      fragmentShader: aboutPlaneFrag,
      uniforms: {
        tA: { value: null },
        tB: { value: null },
        noise: { value: this.noise },
        vUvScale: { value: new THREE.Vector2(1, 1) },
        hoverN: { value: 1 },
        opacityN: { value: 0.1 },
        u_isHovered: { value: false },
        f_type: { value: 1 },
        u_time: { value: 0 },
        u_res: { value: new THREE.Vector2(window.innerWidth * dpr, window.innerHeight * dpr) },
        radius: { value: 0.003 },
        ttP: { value: 0 },
        device: { value: narrow ? 1 : 0 },
        u_mousePow: { value: 0 },
        pw: { value: 0 },
        u_type: { value: 1 },
        uMouse: { value: new THREE.Vector2(0.5, 0.5) },
      },
    });

    this.mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(Math.max(rect.width, 1), Math.max(rect.height, 1), 36, 36),
      this.material,
    );
    this.mesh.visible = false;
    this.stage.scene.add(this.mesh);
    this.baseW = Math.max(rect.width, 1);
    this.baseH = Math.max(rect.height, 1);

    this.stage.onTick = this.tick;
    // the About effect is mix(uv, warpedUV, 0.) = a plain copy: draw straight to screen
    this.stage.needsEffect = () => false;
    this.stage.onResizeCallback = this.onResize;

    loadTexture(imageUrl(PORTRAIT_SRC, narrow ? 1080 : 1920))
      .then((texture) => {
        this.material.uniforms.tA.value = texture;
        this.material.uniforms.tB.value = texture;
        this.mesh.visible = true;
      })
      .catch(() => undefined);
  }

  private baseW: number;
  private baseH: number;

  get canvas() {
    return this.stage.canvas;
  }

  private tick = (stage: GLStage) => {
    this.time += 0.008;
    const u = this.material.uniforms;
    const r = this.target.getBoundingClientRect();
    const c = stage.canvas.getBoundingClientRect();
    const W = stage.width;
    const H = stage.height;

    if (r.width > 1 && r.height > 1) {
      this.mesh.position.set(r.left - c.left + r.width / 2 - W / 2, H / 2 - (r.top - c.top + r.height / 2), 0);
      this.mesh.scale.set(r.width / this.baseW, r.height / this.baseH, 1);

      const boxAspect = r.width / r.height;
      (u.vUvScale.value as THREE.Vector2).set(
        boxAspect > PORTRAIT_ASPECT ? 1 : boxAspect / PORTRAIT_ASPECT,
        boxAspect > PORTRAIT_ASPECT ? PORTRAIT_ASPECT / boxAspect : 1,
      );
    }

    u.u_time.value = this.time;
    u.ttP.value = this.reveal.value;
    if (!this.narrow) {
      (u.uMouse.value as THREE.Vector2).set(stage.mouse.cursor.ax, stage.mouse.cursor.ay);
      u.u_mousePow.value = Math.max(stage.mouse.pow, 0.1);
      (stage.uniforms.uMouse.value as THREE.Vector2).set(stage.mouse.cursor.ax, stage.mouse.cursor.ay);
    }
  };

  private onResize = (stage: GLStage) => {
    const dpr = stage.pixelRatio;
    (this.material.uniforms.u_res.value as THREE.Vector2).set(stage.width * dpr, stage.height * dpr);
    (stage.uniforms.resolution.value as THREE.Vector2).set(1, stage.height / stage.width);
  };

  destroy() {
    this.stage.destroy();
  }
}
