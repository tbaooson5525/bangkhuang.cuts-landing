"use client";

import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { SplitText } from "gsap/SplitText";
import { Scroller } from "@/lib/scroll";
import { isMobile, isNarrow } from "@/lib/device";
import { useLayoutMode } from "@/lib/use-layout-mode";
import { FEATURED } from "@/lib/photos";
import { Splash } from "@/components/splash";
import { TransitionLink } from "@/components/transition-link";
import { useTransition } from "@/components/transition-provider";
import { AboutScene } from "./about-scene";

gsap.registerPlugin(SplitText);

const html = () => document.documentElement;
const clamp = (v: number, min: number, max: number) => Math.min(Math.max(v, min), max);

const PROFILES: [string, string][] = [
  ["1987", "Born in Toyama Prefecture, Japan"],
  ["2011", "Graduated from Kyoto Prefectural University, Department of Environmental Design"],
  ["2016", "Transitioned from design and planning role at a furniture manufacturer"],
  ["2017", "Moved from Osaka to Tokyo, gaining diverse experience on various photo shoots as an assistant"],
  ["2022", "Established own practice, currently based in Tokyo"],
];

const AWARDS: [string, string][] = [
  ["2014", "Selected for ONAEBA Kansai Vol.15"],
  ["2016", "Featured in NEW JAPAN PHOTO ISSUE.1"],
  ["2016", "Exhibited at KG+2016 @ Antenna Media, Kyoto"],
  ["2016", "Featured in NEW JAPAN PHOTO ISSUE.3"],
  ["2022", "Exhibited at NEW JAPAN PHOTO ISSUE.4 LAUNCH EXHIBITION @ IMA CONCEPT STORE, Tokyo"],
];

function Split({ children }: { children: React.ReactNode }) {
  return <span data-split="">{children}</span>;
}

function InfoList({ rows }: { rows: [string, string][] }) {
  return (
    <ul className="p-about__info">
      {rows.map(([year, text], i) => (
        <li className="fs-s p-about__info-list" key={`${year}-${i}`}>
          <span className="year">
            <Split>{year}</Split>
          </span>
          <span>
            <Split>{text}</Split>
          </span>
        </li>
      ))}
    </ul>
  );
}

export function AboutView() {
  const rootRef = useRef<HTMLDivElement>(null);
  const transition = useTransition();
  const api = useRef(transition);
  api.current = transition;
  const [randomImage, setRandomImage] = useState<string | null>(null);
  const layoutMode = useLayoutMode();

  useEffect(() => {
    setRandomImage(FEATURED[Math.floor(Math.random() * FEATURED.length)]);
  }, []);

  useEffect(() => {
    const root = rootRef.current;
    if (!root || !layoutMode) return;

    let cancelled = false;
    const q = <T extends Element>(sel: string) => root.querySelector<T>(sel);
    const qa = <T extends Element>(sel: string) => Array.from(root.querySelectorAll<T>(sel));
    const ctx = gsap.context(() => undefined, root);

    const narrow = isNarrow();
    html().classList.add("is-load__before");

    const stageEl = q<HTMLElement>(".p-about__stage")!;
    const scrollEl = q<HTMLElement>(".p-about__scroll")!;
    const wrapper = q<HTMLElement>(".p-about__wrapper")!;
    const portrait = q<HTMLElement>(narrow ? ".p-about__profile" : ".p-about__portrait")!;
    const canvasWrap = q<HTMLElement>(".js-canvas__wrap")!;
    const splashTitle = q<HTMLElement>(".l-splash__title")!;
    const splashBg = q<HTMLElement>(".l-splash__bg")!;
    const splashFront = q<HTMLElement>(".l-splash__front")!;
    const splashWrap = q<HTMLElement>(".l-splash__front-wrap")!;
    const splashInner = q<HTMLElement>(".l-splash__front-inner")!;
    const splashBottom = q<HTMLElement>(".l-splash__bottom")!;
    const splashNum = q<HTMLElement>(".l-splash__num")!;
    const portraitBox = q<HTMLElement>(".p-about__portrait")!;

    const scene = new AboutScene(canvasWrap, portrait, narrow);

    // ---- text reveal ---------------------------------------------------
    const splits: SplitText[] = [];
    const items = qa<HTMLElement>("[data-split]").map((el) => {
      const state = { revealed: false, lines: [] as Element[] };
      const split = SplitText.create(el, {
        type: "lines",
        mask: "lines",
        autoSplit: true,
        onSplit: (self: SplitText) => {
          state.lines = self.lines;
          gsap.set(self.lines, { yPercent: state.revealed ? 0 : 110 });
          gsap.set(el, { visibility: "visible" });
        },
      });
      splits.push(split);
      return { el, state };
    });
    // Safety net: never leave copy hidden if splitting is unavailable.
    const failsafe = setTimeout(() => items.forEach(({ el }) => (el.style.visibility = "visible")), 3000);

    let observer: IntersectionObserver | null = null;
    const startReveal = () => {
      observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            const item = items.find((i) => i.el === entry.target);
            if (!item || item.state.revealed) return;
            item.state.revealed = true;
            gsap.to(item.state.lines, { yPercent: 0, duration: 1.2, ease: "expo.out", stagger: 0.08 });
          });
        },
        { threshold: 0.01 },
      );
      items.forEach(({ el }) => observer!.observe(el));
    };

    // ---- scrolling + end-of-page splash -------------------------------
    let leaving = false;
    let metrics = { contentHeight: 1, wrapperHeight: 1 };
    const measure = () => {
      metrics = { contentHeight: scrollEl.offsetHeight, wrapperHeight: wrapper.offsetHeight };
    };
    measure();
    window.addEventListener("resize", measure);

    const resetSplash = () => {
      html().classList.remove("--b");
      splashNum.textContent = "0";
      splashBg.style.opacity = "0.25";
      splashInner.style.width = "30%";
      splashWrap.style.clipPath = narrow ? "inset(40vh 40vw 40vh 40vw)" : "inset(40vh 46vw 40vh 46vw)";
      splashFront.style.top = narrow ? "83vh" : "50vh";
      splashBottom.style.bottom = "0px";
    };

    const scroller = new Scroller({
      axis: "y",
      speed: narrow ? 200 : 150,
      drag: isMobile(),
      keys: true,
      getMax: () => metrics.contentHeight - window.innerHeight,
      onUpdate: (s) => {
        const y = s.value;
        const H = window.innerHeight;
        scrollEl.style.transform = `translate3d(0,${-y}px,0)`;

        const start = metrics.contentHeight - 4 * H;
        const end = metrics.contentHeight - H;

        // The page wipes upward as the text block ends.
        const wrapperBottom = metrics.wrapperHeight - y;
        const wipe = clamp(100 - (wrapperBottom / H) * 100, 0, 100);
        stageEl.style.clipPath = wipe > 0 ? `inset(0vw 0vw ${wipe}vh 0vw)` : "none";

        // Title rises and portrait drifts while the text scrolls.
        const t = start > 0 ? clamp(y / start, 0, 1) : 0;
        splashTitle.style.top = `${Math.max(50 - 50 * t, 0)}vh`;
        if (portraitBox) portraitBox.style.top = `${-7 * t}vh`;

        const e = ((y - start) / (end - start)) * 100;
        if (y > start && y <= end) {
          let i = 0;
          if (e > 50) i = ((e - 50) / 50) * 100;
          const r = (narrow ? H / 1.5 : H / 2) * (e / 100);
          splashBg.style.opacity = String(0.25 - 0.0075 * e);
          if (narrow) {
            splashWrap.style.clipPath = `inset(${40 - 0.1 * i}vh ${40 - 0.15 * i}vw ${40 - 0.1 * i}vh ${40 - 0.15 * i}vw)`;
            splashInner.style.width = `${30 + 0.9 * i}%`;
          } else {
            splashWrap.style.clipPath = `inset(${40 - 0.18 * i}vh ${46 - 0.08 * i}vw ${40 - 0.18 * i}vh ${46 - 0.08 * i}vw)`;
            splashInner.style.width = `${30 + 0.1 * i}%`;
          }
          splashFront.style.top = `${Math.max(H / 2 - 2 * r, 0)}px`;
          splashBottom.style.bottom = `${e / 2 - 50}px`;
          splashNum.textContent = String(Math.floor(Math.min(e + 2, 100)));
          html().classList.toggle("--b", y > start + H - 60);

          if (e >= 98 && !leaving && !api.current.isBusy()) {
            leaving = true;
            scroller.stop();
            api.current.navigate("/");
          }
        } else {
          resetSplash();
        }
      },
    });

    // ---- entrance ------------------------------------------------------
    void api.current.whenReady().then(() => {
      if (cancelled) return;
      html().classList.remove("is-load__before");
      ctx.add(() => {
        gsap.fromTo(scene.canvas, { opacity: 0 }, { opacity: 1, duration: 1 });
        gsap.fromTo(scene.reveal, { value: 0 }, { value: 1, duration: 2.5, delay: 0.25, ease: "power1.out" });
      });
      startReveal();
    });

    return () => {
      cancelled = true;
      clearTimeout(failsafe);
      observer?.disconnect();
      window.removeEventListener("resize", measure);
      splits.forEach((split) => split.revert());
      ctx.revert();
      scroller.destroy();
      scene.destroy();
      html().classList.remove("--b", "is-load__before");
    };
  }, [layoutMode]);

  return (
    <div ref={rootRef} className="p-about">
      <div className="p-about__stage">
        <div className="p-about__portrait" />
        <div className="js-canvas__wrap absolute inset-0 z-[1]" />

        <div className="p-about__scroll">
          <div className="p-about__wrapper">
            <div className="p-about__inner">
              <div className="p-about__image" />
              <div className="p-about__text">
                <div className="p-about__text--inner">
                  <div className="spr-g6" />
                  <h2 className="fs-s u-ac">
                    <Split>Takamitsu Motoyoshi</Split>
                  </h2>
                  <div className="spr-g6" />
                  <p className="fs-m">
                    <Split>
                      He specializes in lifestyle photos and videos. He constantly explores how to incorporate the
                      element of chance, like film photography, into the accuracy and reproducibility he developed
                      through furniture design.
                    </Split>
                  </p>
                  <div className="spr-g3 hide-m" />
                  <div className="spr-g3" />
                  <div className="p-about__info">
                    <div className="p-about__info-list">
                      <h3 className="fs-s u-upper">
                        <Split>Email</Split>
                      </h3>
                      <a className="fs-s c-link__text" href="mailto:mail@photoyoshi.com">
                        <Split>mail@photoyoshi.com</Split>
                      </a>
                    </div>
                    <div className="p-about__info-list">
                      <h3 className="fs-s u-upper">
                        <Split>INSTAGRAM</Split>
                      </h3>
                      <a
                        className="fs-s c-link__text"
                        href="https://www.instagram.com/hongit_"
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <Split>@hongit_</Split>
                      </a>
                    </div>
                  </div>
                  <div className="spr-g10 hide-m" />
                  <div className="spr-g3" />
                </div>

                <div className="p-about__profile" />

                <div className="p-about__text--inner">
                  <div>
                    <p className="fs-s u-ac">
                      <Split>Profiles</Split>
                    </p>
                    <div className="spr-g" />
                    <div className="spr-g05" />
                    <InfoList rows={PROFILES} />
                  </div>
                  <div className="spr-g3" />
                  <div>
                    <p className="fs-s u-ac">
                      <Split>Awards</Split>
                    </p>
                    <div className="spr-g" />
                    <div className="spr-g05" />
                    <InfoList rows={AWARDS} />
                  </div>
                  <div className="spr-g4" />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <Splash
        imageSrc={randomImage}
        text={
          <TransitionLink href="/" className="fs-s c-link__text">
            Go to Index
          </TransitionLink>
        }
      />
    </div>
  );
}
