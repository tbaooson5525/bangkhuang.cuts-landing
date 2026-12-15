import * as THREE from "three";
import { getSharedNoise, setSharedNoise } from "./context";

/**
 * The original site ships a `noise3.jpg` mask that is not part of the mirror,
 * so we synthesise an equivalent: smooth fractal value-noise stretched to the
 * full 0..1 range. The shaders threshold it against a radial falloff, which
 * produces the organic "dissolve" reveal around the cursor.
 */
export function createNoiseTexture(size = 256): THREE.DataTexture {
  const cached = getSharedNoise();
  if (cached) return cached;

  const cells = 8;
  const octaves = 4;

  // Seeded PRNG so the texture is identical between loads.
  let seed = 1337;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // One periodic lattice per octave.
  const lattices: Float32Array[] = [];
  for (let o = 0; o < octaves; o++) {
    const n = cells * 2 ** o;
    const lattice = new Float32Array(n * n);
    for (let i = 0; i < lattice.length; i++) lattice[i] = rand();
    lattices.push(lattice);
  }

  const smooth = (t: number) => t * t * (3 - 2 * t);
  const sample = (lattice: Float32Array, n: number, x: number, y: number) => {
    const fx = x * n;
    const fy = y * n;
    const x0 = Math.floor(fx);
    const y0 = Math.floor(fy);
    const tx = smooth(fx - x0);
    const ty = smooth(fy - y0);
    const x1 = (x0 + 1) % n;
    const y1 = (y0 + 1) % n;
    const xi = x0 % n;
    const yi = y0 % n;
    const a = lattice[yi * n + xi];
    const b = lattice[yi * n + x1];
    const c = lattice[y1 * n + xi];
    const d = lattice[y1 * n + x1];
    return a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty;
  };

  const values = new Float32Array(size * size);
  let min = Infinity;
  let max = -Infinity;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let amp = 1;
      let total = 0;
      let norm = 0;
      for (let o = 0; o < octaves; o++) {
        const n = cells * 2 ** o;
        total += sample(lattices[o], n, x / size, y / size) * amp;
        norm += amp;
        amp *= 0.5;
      }
      const v = total / norm;
      values[y * size + x] = v;
      if (v < min) min = v;
      if (v > max) max = v;
    }
  }

  const data = new Uint8Array(size * size * 4);
  for (let i = 0; i < values.length; i++) {
    const v = Math.round(((values[i] - min) / (max - min)) * 255);
    data[i * 4] = v;
    data[i * 4 + 1] = v;
    data[i * 4 + 2] = v;
    data[i * 4 + 3] = 255;
  }

  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return setSharedNoise(texture);
}
