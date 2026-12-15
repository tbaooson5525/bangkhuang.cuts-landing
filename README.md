# photoyoshi

Rewrite of the photoyoshi.com portfolio on Next.js 15 (App Router), React 19, Tailwind 3, GSAP and Three.js.

```bash
npm install
npm run dev      # http://localhost:3000
npm run build && npm start
```

## Structure

```
src/
  app/                  routes: / , /[category] (lifestyle|portrait|landscape), /about
  components/
    home/               infinite WebGL grid, Grid/Full modes, splash intro
    work/               category page: thumbnail strip + zoomable WebGL photo
    about/              portrait plane, SplitText reveal, end-of-page splash
    transition-*.tsx    page wipe between routes (GSAP clip-path)
    site-header.tsx, splash.tsx, scope.tsx, logo.tsx
  lib/
    gl/                 GLStage (renderer/camera/composer), shaders, noise, mouse
    scroll.ts           custom smooth scroller (infinite / finite, wheel, drag, keys)
    photos.ts           helpers; data lives in src/data/photos.ts
public/
  assets/, uploads/     images copied from the original site
```

## Notes

- Plane shaders are the original ones; the full-screen post-effect shaders had dead code removed.
- The original `noise3.jpg` mask was not in the archive, so `lib/gl/noise.ts` generates an equivalent texture.
- The site now uses "Lifestyle" instead of "Interior" (mirror from photogallery.zip).
- 8 photos (2 Lifestyle, 6 Portrait) are not included: the HTTrack mirror got 404s for file names containing
  Japanese characters (the crawler mangled the URLs) and saved HTML error pages instead of images. Download
  them from the live site, drop them into `public/uploads/...` and add them to `src/data/photos.ts`;
  the counts in the UI are derived from the data.
- Thumbnails and WebGL textures are static, pre-resized files under `public/img/<256|384|1080>/` (see Images below).
- Font: Helvetica stack. The original used an Adobe Fonts kit (Neue Haas Grotesk Display).

## Scrolling and rendering (why it is smooth)

- `lib/scroll.ts` uses the original constants (ease .125, drag ratio 1.8, power tweens .9 s / 1 s). Infinite strips ease
  once, finite pages twice, like the original. Easing is frame-rate independent and runs before the WebGL tick.
- Textures are decoded off the main thread and uploaded to the GPU ahead of time in a per-frame queue
  (`GLStage.prepare`). The Work page keeps the photos around the selected one ready, so switching never uploads.
- The full-screen effect pass is skipped when it would be a plain copy (always on About, only while zooming on Work,
  only when scrolling / mode changing / Full mode / mobile on Home). Render targets are 8-bit.
- The scroll axis follows the layout: when the phone rotates or the window crosses 680px, the page rebuilds its
  scroller and scene (`lib/use-layout-mode.ts`). The original reloads the page for this.

## Images

Resizing on request (the Next image optimizer) made the first load slow, so every photo has pre-generated copies:

```bash
pip install pillow
python3 scripts/make_variants.py   # public/uploads/** and the About portrait -> public/img/<width>/...
```

Run it again whenever you add photos (it only writes missing or outdated files). `imageUrl(src, width)` in
`src/lib/photos.ts` maps a photo to its copy; the original 2048px file is the "large" tier. `/img`, `/uploads` and
`/assets` are served with a one-year immutable cache, so give a replaced photo a new file name.

## One WebGL context

`lib/gl/context.ts` creates a single renderer/canvas for the whole app. Pages only move the canvas into their own
container; destroying and recreating a context on every route change (`forceContextLoss`) froze the main thread in the
middle of the page transition. `lib/gl/warmup.ts` compiles every shader (for the screen and for the effect target)
while the browser is idle, and `GLStage` skips redrawing the page that is being wiped away and defers texture
uploads while a transition runs.

# bangkhuang.cuts-landing
