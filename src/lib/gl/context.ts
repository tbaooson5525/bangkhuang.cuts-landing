import * as THREE from "three";

interface SharedGL {
  renderer: THREE.WebGLRenderer;
  canvas: HTMLCanvasElement;
}

let shared: SharedGL | null = null;

/**
 * One WebGL context for the whole app. Creating a context, compiling the
 * shaders and (above all) destroying it with `forceContextLoss()` on every
 * page change stalled the main thread for hundreds of milliseconds, right in
 * the middle of the page transition. The canvas is simply moved from page to
 * page instead; the context and its compiled programs stay alive.
 */
export function getGL(): SharedGL {
  if (!shared) {
    const canvas = document.createElement("canvas");
    const renderer = new THREE.WebGLRenderer({
      canvas,
      // the scene goes through render targets or a full-screen quad: MSAA on the
      // backbuffer would only cost fill rate
      antialias: false,
      alpha: true,
      powerPreference: "high-performance",
    });
    renderer.setClearColor(0x000000, 0);
    // Reading the program log right after linking makes the main thread wait for the
    // driver and defeats parallel shader compilation. It is a debugging aid only.
    renderer.debug.checkShaderErrors = process.env.NODE_ENV !== "production";
    shared = { renderer, canvas };
  }
  return shared;
}

/** Cheap, shared noise mask: generating it costs ~25 ms, so do it once. */
let noise: THREE.DataTexture | null = null;
export function setSharedNoise(texture: THREE.DataTexture) {
  texture.userData.shared = true;
  noise = texture;
  return texture;
}
export function getSharedNoise() {
  return noise;
}
