"use client";

import { useEffect, useRef } from "react";
import Image from "next/image";
import gsap from "gsap";
import { Scroller } from "@/lib/scroll";
import { isMobile, isNarrow } from "@/lib/device";
import { useLayoutMode } from "@/lib/use-layout-mode";
import { CATEGORY_LABEL, PHOTOS, imageUrl, type Category } from "@/lib/photos";
import { Scope } from "@/components/scope";
import { useTransition } from "@/components/transition-provider";
import { WorkScene } from "./work-scene";

const html = () => document.documentElement;

export function WorkView({ category }: { category: Category }) {
  const photos = PHOTOS[category];
  const rootRef = useRef<HTMLDivElement>(null);
  const transition = useTransition();
  const api = useRef(transition);
  api.current = transition;
  const layoutMode = useLayoutMode();

  useEffect(() => {
    const root = rootRef.current;
    if (!root || !layoutMode) return;

    let cancelled = false;
    const q = <T extends Element>(sel: string) => root.querySelector<T>(sel);
    const qa = <T extends Element>(sel: string) => Array.from(root.querySelectorAll<T>(sel));
    const ctx = gsap.context(() => undefined, root);

    const narrow = isNarrow();
    // Phones in portrait get a horizontal strip, everything else a vertical one.
    const horizontal = narrow && window.innerWidth < window.innerHeight;

    const list = q<HTMLElement>(".p-cate__lists")!;
    list.removeAttribute("style");
    const thumbs = qa<HTMLElement>(".p-cate__tmb-wrap");
    const canvasWrap = q<HTMLElement>(".js-canvas__wrap")!;
    const bg = q<HTMLElement>(".l-canvas__bg")!;

    const scene = new WorkScene(canvasWrap, photos, narrow, (over) => {
      html().classList.toggle("c-zoom", over);
    });

    // ---- strip geometry ------------------------------------------------
    let step = 1;
    const layout = () => {
      const first = thumbs[0];
      if (!first) return;
      const second = thumbs[1];
      const W = window.innerWidth;
      const H = window.innerHeight;
      if (horizontal) {
        step = second ? second.offsetLeft - first.offsetLeft : first.offsetWidth + 10;
        list.style.left = `${W / 2 - first.offsetWidth / 2}px`;
      } else {
        step = second ? second.offsetTop - first.offsetTop : first.offsetHeight + 10;
        list.style.top = `${H / 2 - first.offsetHeight / 2}px`;
      }
      // a hidden or single-item strip would give 0 and break the maths below
      if (!second || step < 1) step = 1;
    };
    layout();
    window.addEventListener("resize", layout);

    // ---- scrolling -----------------------------------------------------
    let index = -1;
    const select = (i: number) => {
      if (i === index) return;
      index = i;
      thumbs.forEach((t, n) => t.classList.toggle("active", n === i));
      scene.setIndex(i);
    };

    const scroller = new Scroller({
      axis: horizontal ? "x" : "y",
      speed: narrow ? 200 : 80,
      drag: isMobile(),
      getMax: () => Math.max((thumbs.length - 1) * step, 0),
      onUpdate: (s) => {
        list.style.transform = horizontal
          ? `translate3d(${-s.value}px,0,0)`
          : `translate3d(0,${-s.value}px,0)`;
        select(Math.min(Math.max(Math.round(s.value / step), 0), thumbs.length - 1));
      },
    });

    const goTo = (i: number) => scroller.setTo(Math.min(Math.max(i, 0), thumbs.length - 1) * step);

    const onListClick = (e: MouseEvent) => {
      if (scroller.justDragged || scroller.stopped) return;
      const wrap = (e.target as HTMLElement).closest<HTMLElement>(".p-cate__tmb-wrap");
      if (wrap) goTo(thumbs.indexOf(wrap));
    };
    list.addEventListener("click", onListClick);

    // ---- zoom ----------------------------------------------------------
    const setZoom = (on: boolean) => {
      html().classList.toggle("l-zoom", on);
      gsap.to(bg, { opacity: on ? 1 : 0, duration: on ? 0.5 : 0.4 });
      if (on) scroller.stop();
      else scroller.start();
      scene.toggleZoom();
    };

    const onClick = (e: MouseEvent) => {
      if (api.current.isBusy() || scroller.justDragged) return;
      const target = e.target as HTMLElement;
      if (target.closest("a, button")) return;
      if (scene.zoomed) {
        setZoom(false);
        return;
      }
      if (target.closest(".p-cate__lists")) return;
      scene.stage.mouse.mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
      scene.stage.mouse.mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
      if (scene.hit()) setZoom(true);
    };
    window.addEventListener("click", onClick);

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && scene.zoomed) return setZoom(false);
      if (scene.zoomed) return;
      const next = horizontal ? "ArrowRight" : "ArrowDown";
      const prev = horizontal ? "ArrowLeft" : "ArrowUp";
      if (e.key === next) goTo(index + 1);
      else if (e.key === prev) goTo(index - 1);
    };
    window.addEventListener("keydown", onKey);

    select(0);

    // ---- entrance (after the page wipe finishes) -----------------------
    void api.current.whenReady().then(() => {
      if (cancelled) return;
      ctx.add(() => {
        scene.setShown(true);
        gsap.fromTo(scene.canvas, { opacity: 0 }, { opacity: 1, duration: 1 });
        gsap.set(list, { opacity: 1 });
        // 37+ thumbnails animating clip-path at once is a lot of paint; the ones
        // outside the viewport are not seen, so they just fade in with the list.
        const onScreen = thumbs.filter((t) => {
          const r = t.getBoundingClientRect();
          return r.bottom > 0 && r.top < window.innerHeight && r.right > 0 && r.left < window.innerWidth;
        });
        gsap.from(onScreen, {
          ...(horizontal ? { yPercent: 150, clipPath: "inset(100% 0 0 0)" } : { xPercent: 80, clipPath: "inset(0 70% 0 30%)" }),
          duration: 1.5,
          ease: "power4.out",
          stagger: 0.06,
          delay: 0.2,
          clearProps: "transform,clipPath",
        });
        gsap.to(root.querySelectorAll(".to:not(.p-cate__border)"), { opacity: 1, duration: 0.5, delay: 0.5 });
        gsap.to(root.querySelector(".p-cate__border"), { opacity: 0.5, duration: 0.5, delay: 0.5 });
      });
    });

    return () => {
      cancelled = true;
      window.removeEventListener("resize", layout);
      window.removeEventListener("click", onClick);
      window.removeEventListener("keydown", onKey);
      list.removeEventListener("click", onListClick);
      ctx.revert();
      list.removeAttribute("style");
      scroller.destroy();
      scene.destroy();
      html().classList.remove("c-zoom", "l-zoom");
    };
  }, [photos, layoutMode]);

  return (
    <div ref={rootRef}>
      <div className="js-wrapper p-cate">
        <div className="js-page__cover" />
        <div className="js-page">
          <div className="p-cate__lists">
            {photos.map((photo, i) => (
              <div className="p-cate__tmb-wrap" key={photo.src}>
                <Image
                  className="p-cate__tmb-img"
                  src={imageUrl(photo.src, 256)}
                  alt={`${CATEGORY_LABEL[category]} ${i + 1}`}
                  fill
                  unoptimized
                  loading="eager"
                  onLoad={(e) => e.currentTarget.classList.add("is-loaded")}
                />
              </div>
            ))}
          </div>
        </div>

        <div className="p-cate__fixed">
          <div className="p-cate__border to" />
          <div className="p-cate__scope to">
            <Scope />
          </div>
          <div className="p-cate__category">
            <p className="fs-s u-upper u-sub to">Category</p>
            <h2 className="fs-s to">{CATEGORY_LABEL[category]}</h2>
          </div>
        </div>

        <div className="js-canvas__wrap">
          <div className="l-canvas__bg" />
        </div>
      </div>
    </div>
  );
}
