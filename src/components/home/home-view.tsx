"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { Scroller } from "@/lib/scroll";
import { isMobile, isNarrow } from "@/lib/device";
import { useLayoutMode } from "@/lib/use-layout-mode";
import {
  CATEGORIES,
  CATEGORY_LABEL,
  PHOTOS,
  TOTAL_PHOTOS,
  shuffled,
  type Category,
  type Photo,
} from "@/lib/photos";
import { cn } from "@/lib/cn";
import { Scope } from "@/components/scope";
import { Splash } from "@/components/splash";
import { TransitionLink } from "@/components/transition-link";
import { useTransition } from "@/components/transition-provider";
import { HomeScene, type HomeSlot } from "./home-scene";

type Mode = "grid" | "full";

interface SectionData {
  category: Category;
  columns: Photo[][];
}

const SECTION_ORDER: Category[] = ["lifestyle", "landscape", "portrait", "lifestyle", "landscape", "portrait"];

/** Each section shows ten random photos of its category: two columns of five. */
function buildSections(): SectionData[] {
  return SECTION_ORDER.map((category) => {
    const source = PHOTOS[category];
    const pool = shuffled(source);
    const take = () => {
      const column = pool.splice(0, 5);
      while (column.length < 5) column.push(source[Math.floor(Math.random() * source.length)]);
      return column;
    };
    return { category, columns: [take(), take()] };
  });
}

/** The splash plays once per visit; later visits to "/" skip straight to the grid. */
let splashPlayed = false;

const html = () => document.documentElement;

export function HomeView() {
  const rootRef = useRef<HTMLDivElement>(null);
  const built = useRef(false);
  const [sections, setSections] = useState<SectionData[] | null>(null);
  const [splashGone, setSplashGone] = useState(false);
  const layoutMode = useLayoutMode();
  const transition = useTransition();
  const api = useRef(transition);
  api.current = transition;

  // Random layout is client-only so SSR and hydration agree.
  useEffect(() => {
    if (built.current) return;
    built.current = true;
    setSections(buildSections());
  }, []);

  useEffect(() => {
    const root = rootRef.current;
    if (!sections || !root || !layoutMode) return;

    let cancelled = false;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const later = (fn: () => void, ms: number) => {
      timers.push(setTimeout(() => !cancelled && fn(), ms));
    };

    const mobile = isMobile();
    const ctx = gsap.context(() => undefined, root);
    const q = <T extends Element>(sel: string) => root.querySelector<T>(sel);
    const qa = <T extends Element>(sel: string) => Array.from(root.querySelectorAll<T>(sel));

    html().classList.add("l-light", "is-load__before");
    html().dataset.mode = "grid";

    // ---- slots ---------------------------------------------------------
    const slotEls = qa<HTMLElement>("[data-slot]");
    const slots: HomeSlot[] = slotEls.map((el) => {
      const sec = Number(el.dataset.sec);
      const col = Number(el.dataset.col);
      const idx = Number(el.dataset.idx);
      const photo = sections[sec].columns[col][idx];
      const size = el.parentElement!.offsetWidth || 100;
      const landscape = photo.width > photo.height;
      return {
        el,
        photo,
        category: sections[sec].category,
        index: idx,
        section: sec,
        column: sec * 2 + col,
        baseW: landscape ? size : size * 0.65,
        baseH: landscape ? size * 0.65 : size,
      };
    });

    const columns = qa<HTMLElement>(".gl-inner").map((col) =>
      Array.from(col.querySelectorAll<HTMLElement>(".gl-img")),
    );
    const orientOf = (el: HTMLElement) => el.dataset.orient === "landscape";

    const canvasWrap = q<HTMLElement>(".js-canvas__wrap")!;
    const scene = new HomeScene(canvasWrap, slots, mobile);
    const params = scene.params;

    // ---- infinite strip ------------------------------------------------
    const sectionEls = qa<HTMLElement>(".c-section");
    let metrics: { left: number; width: number }[] = [];
    let total = 1;
    const measure = () => {
      sectionEls.forEach((el) => (el.style.transform = ""));
      const origin = sectionEls[0]?.offsetLeft ?? 0;
      metrics = sectionEls.map((el) => ({ left: el.offsetLeft - origin, width: el.offsetWidth }));
      total = Math.max(
        metrics.reduce((s, m) => s + m.width, 0),
        1,
      );
    };
    measure();

    let dirty = true;
    const scroller = new Scroller({
      axis: "x",
      infinite: true,
      speed: mobile ? 200 : 80,
      drag: true,
      keys: true,
      onUpdate: (s) => {
        if (!s.moved && !dirty) return;
        dirty = false;
        const W = window.innerWidth;
        const left = ((s.value % total) + total) % total;
        const buffer = W * 0.2;
        for (let i = 0; i < sectionEls.length; i++) {
          const m = metrics[i];
          let x = -left;
          if (x < -m.width - m.left - buffer) x += total;
          if (m.left + x - W > buffer) x -= total;
          sectionEls[i].style.transform = `translate3d(${x}px,0,0)`;
          // full-bleed heroes overhang their column, so keep a generous margin
          const start = m.left + x;
          scene.sectionVisible[i] = start + m.width > -W * 0.6 && start < W * 1.6;
        }
      },
    });
    scene.scroller = scroller;

    const onResize = () => {
      measure();
      dirty = true;
    };
    window.addEventListener("resize", onResize);

    // ---- category label ------------------------------------------------
    const items = qa<HTMLElement>(".p-home__category--item");
    scene.onCategoryChange = (category) => {
      items.forEach((item) => item.classList.toggle("active", item.dataset.category === category));
    };

    // ---- modes ---------------------------------------------------------
    let mode: Mode = "grid";
    const narrowPortrait = () => isNarrow() && window.innerWidth < window.innerHeight;
    const heroShift = () => (mobile ? 4.5 : 2.5);
    const titleFade = () => {
      gsap.to(".p-home__category--title", { opacity: 0, duration: 0.3 });
      gsap.to(".p-home__category--title", { opacity: 1, duration: 0.5, delay: 1.25 });
    };

    const enterFull = () =>
      ctx.add(() => {
        if (mode === "full") return;
        mode = "full";
        html().dataset.mode = "full";
        const W = window.innerWidth;
        const H = window.innerHeight;

        later(() => scroller.scrollTo(scroller.delta1 + W * heroShift(), 2), 50);
        gsap.to(params, { mode: 1, duration: 2, delay: 0.5 });
        titleFade();

        columns.forEach((slotsInColumn, columnIndex) => {
          gsap.killTweensOf(slotsInColumn);
          const [s0, s1, s2, s3, s4] = slotsInColumn;
          if (columnIndex % 4 === 0) {
            const tall = narrowPortrait();
            gsap.to(s2, {
              width: tall ? "calc(100vw - var(--grid))" : "49vw",
              duration: 2,
              ease: tall ? "power4.out" : "power3.out",
            });
            gsap.to(s2, { height: tall ? "120vh" : "150vh", duration: 2, ease: tall ? "power2.inOut" : "power3.inOut" });
          } else {
            gsap.to(s2, { width: 0, duration: 0.6, ease: "power4.out" });
          }
          const ease = "power2.out";
          gsap.to(s0, { height: 0, y: -0.5 * (s0.getBoundingClientRect().top + s0.clientHeight), duration: 0.4, ease });
          gsap.to(s1, {
            height: 0,
            y: -0.5 * (s1.getBoundingClientRect().top + s1.clientHeight),
            duration: 0.5,
            ease,
            delay: 0.1,
          });
          gsap.to(s3, {
            height: 0,
            y: -0.5 * (s3.getBoundingClientRect().top - H - s3.clientHeight),
            duration: 0.5,
            ease,
            delay: 0.1,
          });
          gsap.to(s4, { height: 0, y: -0.5 * (s4.getBoundingClientRect().top - H - s4.clientHeight), duration: 0.4, ease });
        });

        later(() => {
          html().classList.remove("l-light");
          html().classList.add("l-dark");
        }, 500);

        gsap
          .timeline()
          .to(params, { modeChangePow: 1, duration: 0.75, ease: "power1.out" })
          .to(params, { modeChangePow: 0, duration: 2.5, ease: "power2.out" });
      });

    const enterGrid = () =>
      ctx.add(() => {
        if (mode === "grid") return;
        mode = "grid";
        html().dataset.mode = "grid";
        html().classList.remove("l-dark");
        html().classList.add("l-light");
        const W = window.innerWidth;

        gsap.to(params, { mode: 0, duration: 1 });
        titleFade();
        later(() => scroller.scrollTo(scroller.delta1 + W * heroShift(), 3, "expo.out"), 50);

        columns.forEach((slotsInColumn) => {
          gsap.killTweensOf(slotsInColumn);
          slotsInColumn.forEach((el, i) => {
            const landscape = orientOf(el);
            const hero = i === 2;
            gsap.to(el, {
              width: landscape ? "100%" : "65%",
              duration: 1.5,
              ease: "power4.out",
              delay: hero ? 0.25 : 0.7,
            });
            gsap.to(el, {
              height: landscape ? "65%" : "100%",
              duration: hero ? 1.25 : 1.5,
              ease: "power4.out",
              delay: hero ? 0.25 : 0.7,
            });
          });
          const [s0, s1, , s3, s4] = slotsInColumn;
          gsap.to(s0, { y: 0, duration: 1.5, ease: "power4.out", delay: 0.6 });
          gsap.to(s1, { y: 0, duration: 1.5, ease: "power4.out", delay: 0.3 });
          gsap.to(s3, { y: 0, duration: 1.5, ease: "power4.out", delay: 0.3 });
          gsap.to(s4, { y: 0, duration: 1.5, ease: "power4.out", delay: 0.6 });
        });

        gsap
          .timeline()
          .to(params, { modeChangePow: 0.5, duration: 0.5, ease: "power1.in" })
          .to(params, { modeChangePow: 0, duration: 2, ease: "power1.out" });
      });

    const gridBtn = q<HTMLButtonElement>(".js-modeGrid");
    const fullBtn = q<HTMLButtonElement>(".js-modeFull");
    const onGridClick = () => !scene.locked && enterGrid();
    const onFullClick = () => !scene.locked && enterFull();
    gridBtn?.addEventListener("click", onGridClick);
    fullBtn?.addEventListener("click", onFullClick);

    // ---- click-through to a category ------------------------------------
    const onClick = (e: MouseEvent) => {
      if (scene.locked || api.current.isBusy() || scroller.justDragged) return;
      if ((e.target as HTMLElement).closest("a, button")) return;
      scene.stage.mouse.mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
      scene.stage.mouse.mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
      const category = scene.pickCategory();
      if (category) api.current.navigate(`/${category}`);
    };
    window.addEventListener("click", onClick);

    // ---- intro ---------------------------------------------------------
    /** Park every slot off-screen / collapsed, ready to fly in. */
    const collapse = () => {
      const H = window.innerHeight;
      columns.forEach((slotsInColumn) => {
        gsap.killTweensOf(slotsInColumn);
        const [s0, s1, s2, s3, s4] = slotsInColumn;
        gsap.set(s2, { width: "187%", height: "20vw" });
        gsap.set(s0, { y: -(s0.getBoundingClientRect().top + s0.clientHeight) });
        gsap.set(s1, { y: -(s1.getBoundingClientRect().top + s1.clientHeight) });
        gsap.set(s3, { y: -(s3.getBoundingClientRect().top - H - s3.clientHeight) });
        gsap.set(s4, { y: -(s4.getBoundingClientRect().top - H - s4.clientHeight) });
      });
      gsap.set(root.querySelectorAll(".to"), { opacity: 0 });
    };

    const revealGrid = () =>
      ctx.add(() => {
        const W = window.innerWidth;
        gsap.fromTo(scene.stage.canvas, { opacity: 0 }, { opacity: 1, duration: 1 });
        scroller.scrollTo(scroller.delta1 + W * (mobile ? 4.48 : 2.125), 3, "power4.out");

        columns.forEach((slotsInColumn) => {
          const [s0, s1, s2, s3, s4] = slotsInColumn;
          const landscape = orientOf(s2);
          gsap.to(s2, { width: landscape ? "100%" : "65%", duration: 2.3, ease: "power4.out", delay: 0.5 });
          gsap.to(s2, { height: landscape ? "65%" : "100%", duration: 1.8, ease: "power4.out" });
          gsap.to(s0, { y: 0, duration: 1.7, ease: "expo.out", delay: 1 });
          gsap.to(s1, { y: 0, duration: 1.7, ease: "expo.out", delay: 0.5 });
          gsap.to(s3, { y: 0, duration: 1.7, ease: "expo.out", delay: 0.5 });
          gsap.to(s4, { y: 0, duration: 1.7, ease: "expo.out", delay: 1 });
        });
        gsap.fromTo(root.querySelectorAll(".to"), { opacity: 0 }, { opacity: 1, duration: 0.5, delay: 1.5 });
        gsap.fromTo(params, { modeChangePow: 1 }, { modeChangePow: 0, duration: 1.5, ease: "power1.out" });

        later(() => {
          scene.locked = false;
          scene.upgradeHeroes();
          html().classList.remove("is-load");
        }, 2500);
      });

    const playSplash = () =>
      ctx.add(() => {
        const mobileLayout = isNarrow();
        const landscapePhone = mobileLayout && window.innerWidth > window.innerHeight;
        html().classList.remove("is-load__before");
        html().classList.add("is-load");

        gsap.set(scene.stage.canvas, { opacity: 0 });
        gsap.to(".l-splash__title", { opacity: 1, duration: 0.4 });
        gsap.to(".l-splash__front", { opacity: 1, duration: 0.3, delay: 0.1 });
        gsap.to(".l-splash__bottom", { opacity: 1, duration: 0.3, delay: 0.15 });
        if (mobileLayout) gsap.set(".l-splash__front-wrap", { clipPath: "inset(30vh 25vw 30vh 25vw)" });

        later(() => {
          collapse();
          const tl = gsap.timeline({
            onComplete: () => !cancelled && setSplashGone(true),
          });
          tl.to(".l-splash .l-splash__title .in span", { top: "-14vw", duration: 0.5, ease: "power1.in", stagger: 0.05 })
            .to(".l-splash .l-splash__title .out span", { top: "0vh", duration: 0.9, ease: "power3.out", stagger: 0.05 }, "<0.2")
            .to(".l-splash h1", { marginTop: "-30vh", duration: 2, ease: "power4.inOut" }, "<0.2");

          if (mobileLayout) {
            tl.to(
              ".l-splash__front-inner",
              landscapePhone
                ? { width: "130%", duration: 1.8, ease: "power2.inOut" }
                : { height: "120%", duration: 1.8, ease: "power2.inOut" },
              "<",
            ).fromTo(
              ".l-splash__front-wrap",
              { clipPath: "inset(30vh 25vw 30vh 25vw)" },
              { clipPath: "inset(0vh 0vw 0vh 0vw)", duration: 1.8, ease: "expo.inOut" },
              "<",
            );
          } else {
            tl.to(".l-splash__front-inner", { width: "130%", duration: 1.8, ease: "power2.inOut" }, "<")
              .fromTo(
                ".l-splash__front-wrap",
                { clipPath: "inset(22vh 38vw 22vh 38vw)" },
                { clipPath: "inset(0vh 0vw 0vh 0vw)", duration: 1.8, ease: "expo.inOut" },
                "<",
              )
              .to(".l-splash__front", { y: "-10vh", duration: 2, ease: "expo.inOut" }, "<");
          }

          tl.fromTo(
            ".l-splash",
            { clipPath: "inset(0vw 0vw 0vw 0vw)" },
            { clipPath: "inset(0vw 0vw 100vh 0vw)", duration: 1.8, ease: "expo.inOut" },
            "<",
          ).call(revealGrid, [], "<1.0");
        }, 700);
      });

    const boot = async () => {
      const first = !splashPlayed;
      const numEl = q<HTMLElement>(".l-splash__num");

      // Fake-but-honest loader: eases toward 99 while real textures download.
      const counter = { value: 0 };
      let real = 0;
      const show = () => {
        if (numEl) numEl.textContent = String(Math.floor(Math.min(99, Math.max(counter.value, real))));
      };
      if (first) gsap.to(counter, { value: 99, duration: 2.4, ease: "power1.out", onUpdate: show });

      const textures = scene.load((done, all) => {
        real = (done / all) * 100;
        show();
      });
      const minimum = new Promise<void>((r) => setTimeout(r, first ? 1500 : 0));
      const ceiling = new Promise<void>((r) => setTimeout(r, 6000));
      await Promise.race([Promise.all([textures, minimum]), ceiling]);
      if (cancelled) return;
      if (numEl) numEl.textContent = "100";

      if (first) {
        splashPlayed = true;
        playSplash();
      } else {
        // Arrived from another page: no splash, just fly the grid in.
        html().classList.remove("is-load__before");
        setSplashGone(true);
        collapse();
        await api.current.whenReady();
        if (!cancelled) revealGrid();
      }
    };
    void boot();

    return () => {
      cancelled = true;
      timers.forEach(clearTimeout);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("click", onClick);
      gridBtn?.removeEventListener("click", onGridClick);
      fullBtn?.removeEventListener("click", onFullClick);
      ctx.revert();
      // everything inline on the slots comes from GSAP; a rebuild must start clean
      qa<HTMLElement>(".gl-img").forEach((el) => el.removeAttribute("style"));
      sectionEls.forEach((el) => (el.style.transform = ""));
      scroller.destroy();
      scene.destroy();
      html().classList.remove("l-dark", "l-light", "is-load", "is-load__before");
      delete html().dataset.mode;
    };
  }, [sections, layoutMode]);

  return (
    <div ref={rootRef}>
      <div className="js-wrapper p-home">
        <div className="js-page">
          <div className="js-body" data-dir="hr">
            <div className="c-content js-gl__wrap">
              {sections?.map((section, si) => (
                <div className="c-section" key={si} data-category={section.category}>
                  <div className="c-inner gl-wrap">
                    {section.columns.map((column, ci) => (
                      <div className="gl-inner" key={ci}>
                        {column.map((photo, pi) => (
                          <div className="gl-img_w" key={`${photo.id}-${pi}`}>
                            <div
                              className="gl-img"
                              data-slot=""
                              data-sec={si}
                              data-col={ci}
                              data-idx={pi}
                              data-orient={photo.width > photo.height ? "landscape" : "portrait"}
                            />
                          </div>
                        ))}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="p-home__fixed">
          <Scope mode="grid" className="p-home__scope" />
          <Scope mode="full" className="p-home__scope" />

          <div className="p-home__category to">
            <div className="p-home__category--title">
              {CATEGORIES.map((category, i) => (
                <TransitionLink
                  key={category}
                  href={`/${category}`}
                  data-category={category}
                  className={cn("p-home__category--item", i === 0 && "active")}
                >
                  <h2 className="fs-xl">{CATEGORY_LABEL[category]}</h2>
                  <p className="--n fs-s">( {PHOTOS[category].length} )</p>
                </TransitionLink>
              ))}
            </div>
            <p className="p-home__category--all fs-s">
              <span className="o">
                <span className="t">/{TOTAL_PHOTOS}Photos</span>
              </span>
            </p>
          </div>

          <div className="p-home__mode to">
            <button type="button" className="js-modeGrid c-btn c-btn__grid" aria-label="Grid mode">
              <div className="c-btn__grid--inner">
                {[0, 1, 2, 3].map((n) => (
                  <span key={n} className="c-btn__grid l">
                    <span />
                    <span />
                    <span />
                  </span>
                ))}
              </div>
            </button>
            <button type="button" className="js-modeFull c-btn c-btn__full" aria-label="Full mode">
              <div className="c-btn__full--inner">
                {[1, 2, 3, 4].map((n) => (
                  <Fragment key={n}>
                    <span className={`c-btn__full l l${n}`}>
                      <span />
                    </span>{" "}
                  </Fragment>
                ))}
              </div>
            </button>
          </div>
        </div>

        <div className="js-canvas__wrap" />
      </div>

      {!splashGone && (
        <Splash
          imageSrc="/assets/img/f.jpg.webp"
          text={
            <>
              Takamitsu Motoyoshi is a photographer based in Japan. “Photoyoshi” is a word that combines “photo” and
              “Motoyoshi.”
            </>
          }
        />
      )}
    </div>
  );
}
