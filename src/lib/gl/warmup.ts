import * as THREE from "three";
import { getGL } from "./context";
import {
  aboutEffectFrag,
  aboutPlaneFrag,
  aboutPlaneVert,
  homeEffectFrag,
  homePlaneFrag,
  homePlaneVert,
  passthroughVert,
  workEffectFrag,
  workPlaneFrag,
  workPlaneVert,
} from "./shaders";

let started = false;
// Never disposed on purpose: while a material that uses a program exists, the
// renderer keeps the compiled program in its cache for every later page.
const keepers: THREE.Material[] = [];

/**
 * Compiles every shader the three pages use, ahead of time and without
 * blocking (compileAsync uses KHR_parallel_shader_compile where available).
 *
 * Programs are keyed by shader source *and* by the output target, so each is
 * compiled twice: for the screen and for a render target (the effect pass path).
 * Without this, the first visit to a page, and the first time the effect pass
 * switches on (the first wheel tick on the home page), compiled a shader in the
 * middle of a frame.
 */
export async function warmupShaders() {
  if (started || typeof window === "undefined") return;
  started = true;
  try {
    const { renderer } = getGL();
    const planes = [
      [homePlaneVert, homePlaneFrag],
      [workPlaneVert, workPlaneFrag],
      [aboutPlaneVert, aboutPlaneFrag],
    ].map(([vertexShader, fragmentShader]) => {
      const material = new THREE.ShaderMaterial({
        vertexShader,
        fragmentShader,
        side: THREE.DoubleSide,
        transparent: true,
      });
      keepers.push(material);
      return new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 1, 1), material);
    });
    const effects = [homeEffectFrag, workEffectFrag, aboutEffectFrag].map((fragmentShader) => {
      const material = new THREE.ShaderMaterial({ vertexShader: passthroughVert, fragmentShader });
      keepers.push(material);
      return new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
    });

    const scene = new THREE.Scene();
    [...planes, ...effects].forEach((m) => scene.add(m));
    const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100);

    // same target settings as the composer's (8-bit, no colour space)
    const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.UnsignedByteType });
    const previous = renderer.getRenderTarget();

    if (renderer.extensions.has("KHR_parallel_shader_compile")) {
      // compileAsync evaluates the program variants synchronously, so the target
      // can be switched back right after the call
      const toScreen = renderer.compileAsync(scene, camera);
      renderer.setRenderTarget(target);
      const toTarget = renderer.compileAsync(scene, camera);
      renderer.setRenderTarget(previous);
      await Promise.all([toScreen, toTarget]);
    } else {
      // No parallel compilation: compile one program at a time with a pause in
      // between, so no single frame has to wait for all of them.
      for (const toTarget of [false, true]) {
        for (const mesh of [...planes, ...effects]) {
          const single = new THREE.Scene();
          single.add(mesh);
          renderer.setRenderTarget(toTarget ? target : null);
          renderer.compile(single, camera);
          renderer.setRenderTarget(previous);
          await new Promise((resolve) => setTimeout(resolve, 40));
        }
      }
    }
    target.dispose();
  } catch {
    /* warm-up is an optimisation only */
  }
}

/** Run the warm-up when the browser is idle, after the first page had its chance. */
export function scheduleWarmup(delay = 800) {
  if (typeof window === "undefined") return;
  const run = () => {
    const ric = (window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number })
      .requestIdleCallback;
    if (ric) ric(() => void warmupShaders(), { timeout: 3000 });
    else setTimeout(() => void warmupShaders(), 0);
  };
  setTimeout(run, delay);
}
