import { CATEGORIES, PHOTOS, type Category, type Photo } from "@/data/photos";

export { CATEGORIES, CATEGORY_LABEL, FEATURED, PHOTOS } from "@/data/photos";
export type { Category, Photo } from "@/data/photos";

export function isCategory(value: string): value is Category {
  return (CATEGORIES as readonly string[]).includes(value);
}

export const TOTAL_PHOTOS = CATEGORIES.reduce((sum, c) => sum + PHOTOS[c].length, 0);

/** Widths that scripts/make_variants.py pre-generates as static files. */
export const VARIANT_WIDTHS = [256, 384, 1080] as const;

/**
 * URL of a resized copy of `src`. The copies are static files made ahead of
 * time (scripts/make_variants.py), so there is no image optimizer round trip
 * and nothing is resized on first request. Any other width returns the
 * original file (the 1920px "large" tier).
 */
export function imageUrl(src: string, width: number) {
  if (!(VARIANT_WIDTHS as readonly number[]).includes(width)) return src;
  return `/img/${width}${src}${src.endsWith(".webp") ? "" : ".webp"}`;
}

export function pad(n: number, size = 2) {
  return String(n).padStart(size, "0");
}

/** Fisher-Yates on a copy. */
export function shuffled<T>(items: readonly T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function aspectOf(photo: Pick<Photo, "width" | "height">) {
  return photo.width / photo.height;
}
