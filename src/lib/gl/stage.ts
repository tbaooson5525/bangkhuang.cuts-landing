import * as THREE from "three";
import gsap from "gsap";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { getGL } from "./context";
import { MouseHandler } from "./mouse";
import { scheduleWarmup } from "./warmup";
import { passthroughVert } from "./shaders";

export interface EffectShader {
  uniforms: Record<string, THREE.IUniform>;
  fragmentShader: string;
}

const FOV = 50;
const UPLOAD_BUDGET_PX = 2_500_000;

/**
 * Shared WebGL plumbing for the three pages.
 *
 * The camera is set up so that one world unit equals one CSS pixel at z = 0,
 * which lets every page place meshes straight from DOM rectangles.
 * Scene -> RenderPass -> full-screen "effect" ShaderPass, like the original.
 */
export class GLStage {
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly renderer: THREE.WebGLRenderer;
  /** Uniforms of the full-screen effect (shared with its pass once created). */
  readonly uniforms: Record<string, THREE.IUniform>;
  readonly mouse = new MouseHandler();
  readonly raycaster = new THREE.Raycaster();
  readonly canvas: HTMLCanvasElement;

  width = window.innerWidth;
  height = window.innerHeight;
  time = 0;

  /** Called every frame before rendering. */
  onTick?: (stage: GLStage) => void;

  /**
   * Whether the full-screen effect currently changes the picture. When it does
   * not (it would be a plain copy), the scene is drawn straight to the screen:
   * half the pixels per frame. Defaults to always on.
   */
  needsEffect?: (stage: GLStage) => boolean;

  private disposed = false;
  // created the first time the effect is needed, not for pages that never use it
  private composer: EffectComposer | null = null;
  private effectShader: EffectShader;
  private uploads: { texture: THREE.Texture; resolve: () => void }[] = [];

  constructor(
    private container: HTMLElement,
    effect: EffectShader,
  ) {
    const gl = getGL();
    this.renderer = gl.renderer;
    this.canvas = gl.canvas;
    this.effectShader = effect;
    this.uniforms = effect.uniforms;

    // the canvas outlives pages: reset whatever the previous page did to it
    this.canvas.removeAttribute("style");
    container.appendChild(this.canvas);
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(this.width, this.height);
    this.renderer.setRenderTarget(null);
    this.renderer.clear();

    this.camera = new THREE.PerspectiveCamera(FOV, this.width / this.height, 0.1, 10000);
    this.updateCamera();

    window.addEventListener("resize", this.onResize);
    gsap.ticker.add(this.tick);
    scheduleWarmup();
  }

  /** Builds RenderPass -> effect pass on first use. */
  private getComposer() {
    if (!this.composer) {
      // 8-bit target: the canvas is 8-bit anyway, and half-float doubles the memory
      // bandwidth of every full-screen pass, which is what hurts phones most.
      const composer = new EffectComposer(
        this.renderer,
        new THREE.WebGLRenderTarget(1, 1, { type: THREE.UnsignedByteType }),
      );
      composer.setPixelRatio(this.pixelRatio);
      composer.setSize(this.width, this.height);
      composer.addPass(new RenderPass(this.scene, this.camera));
      const pass = new ShaderPass(
        new THREE.ShaderMaterial({
          uniforms: this.effectShader.uniforms,
          vertexShader: passthroughVert,
          fragmentShader: this.effectShader.fragmentShader,
        }),
      );
      pass.renderToScreen = true;
      composer.addPass(pass);
      this.composer = composer;
    }
    return this.composer;
  }

  get pixelRatio() {
    return Math.min(window.devicePixelRatio || 1, 2);
  }

  private updateCamera() {
    this.camera.aspect = this.width / this.height;
    this.camera.position.set(0, 0, this.height / 2 / Math.tan((FOV * Math.PI) / 360));
    this.camera.updateProjectionMatrix();
  }

  private onResize = () => {
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(this.width, this.height);
    this.composer?.setPixelRatio(this.pixelRatio);
    this.composer?.setSize(this.width, this.height);
    this.updateCamera();
    this.onResizeCallback?.(this);
  };

  onResizeCallback?: (stage: GLStage) => void;

  /**
   * Upload a texture to the GPU ahead of time. Uploads are spread over frames
   * (about 2.5M pixels per frame, at least one texture) so the first time a
   * texture is drawn it costs nothing; otherwise the upload happens inside the
   * frame that first uses it and shows up as a stutter while scrolling.
   */
  prepare(texture: THREE.Texture): Promise<void> {
    return new Promise((resolve) => {
      if (this.disposed) return resolve();
      this.uploads.push({ texture, resolve });
    });
  }

  private deferredSince = 0;

  private flushUploads() {
    if (!this.uploads.length) return;
    // A struggling frame (slow phone, busy tab) must not get heavier: wait a frame.
    if (gsap.ticker.deltaRatio(60) > 1.6) return;
    // Do not upload textures in the middle of a page transition animation (for at
    // most 3 s, so a stuck transition can never block the page for good).
    if (document.documentElement.classList.contains("is-transition")) {
      this.deferredSince ||= performance.now();
      if (performance.now() - this.deferredSince < 3000) return;
    } else {
      this.deferredSince = 0;
    }
    let budget = UPLOAD_BUDGET_PX;
    while (this.uploads.length && budget > 0) {
      const job = this.uploads.shift()!;
      const image = job.texture.image as { width?: number; height?: number } | undefined;
      budget -= (image?.width ?? 256) * (image?.height ?? 256);
      try {
        this.renderer.initTexture(job.texture);
      } catch {
        /* disposed or lost context: the texture will upload lazily instead */
      }
      job.resolve();
    }
  }

  private tick = () => {
    if (this.disposed) return;
    this.flushUploads();
    this.mouse.update();
    this.onTick?.(this);
    // The page that is being wiped away no longer needs to be redrawn; leaving
    // the GPU to the transition keeps the animation smooth.
    if (document.documentElement.classList.contains("is-leaving")) return;
    if (!this.needsEffect || this.needsEffect(this)) this.getComposer().render();
    else this.renderer.render(this.scene, this.camera);
  };

  /** Intersections with the given meshes under the pointer (NDC). */
  pick(meshes: THREE.Object3D[]) {
    this.raycaster.setFromCamera(new THREE.Vector2(this.mouse.mouse.x, this.mouse.mouse.y), this.camera);
    return this.raycaster.intersectObjects(meshes, false);
  }

  destroy() {
    this.disposed = true;
    this.uploads.splice(0).forEach((job) => job.resolve());
    gsap.ticker.remove(this.tick);
    window.removeEventListener("resize", this.onResize);
    this.mouse.destroy();

    this.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.geometry?.dispose();
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      materials.forEach((m) => {
        Object.values((m as THREE.ShaderMaterial).uniforms ?? {}).forEach((u) => {
          const v = u.value as THREE.Texture | undefined;
          if (v && v.isTexture && !v.userData.shared) v.dispose();
        });
        m.dispose();
      });
    });
    this.scene.clear();
    this.composer?.dispose();
    this.composer = null;
    // The renderer and canvas are shared and stay alive: do not dispose or lose the context.
    if (this.canvas.parentElement === this.container) this.canvas.remove();
  }
}

/**
 * Loads an image and decodes it off the main thread (`img.decode()`), so that
 * building the texture does not block the frame. Resolves once decoded.
 */
export async function loadTexture(url: string): Promise<THREE.Texture> {
  const image = new Image();
  image.decoding = "async";
  image.src = url;
  await image.decode();
  const texture = new THREE.Texture(image);
  texture.needsUpdate = true;
  return texture;
}
