"use client";

import { useRef } from "react";
import { usePathname } from "next/navigation";
import { cva } from "class-variance-authority";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { isCategory } from "@/lib/photos";
import { Logo } from "./logo";
import { TransitionLink } from "./transition-link";

const navLink = cva("c-link__text fs-s", {
  variants: {
    current: { true: "is-nav", false: "" },
  },
  defaultVariants: { current: false },
});

export function SiteHeader() {
  const pathname = usePathname();
  const root = useRef<HTMLElement>(null);
  const previousWasCategory = useRef<boolean | null>(null);

  const segment = pathname.split("/").filter(Boolean)[0] ?? "";
  const inCategory = isCategory(segment);
  const onAbout = segment === "about";
  const onHome = pathname === "/";

  // Work / About roll out, Close rolls in on category pages (and back).
  useGSAP(
    () => {
      const html = document.documentElement;
      html.classList.toggle("l-cate", inCategory);

      const out = ".t.n";
      const incoming = ".t.c";
      const first = previousWasCategory.current === null;

      gsap.to(".cm", { opacity: inCategory ? 0 : 1, duration: first ? 0 : 0.5, delay: first ? 0 : 0.5 });

      if (first || previousWasCategory.current === inCategory) {
        gsap.set(out, { yPercent: inCategory ? -100 : 0 });
        gsap.set(incoming, { yPercent: inCategory ? 0 : 100 });
      } else if (inCategory) {
        const tl = gsap.timeline({ delay: 0.5 });
        tl.to(out, { yPercent: -100, duration: 1, ease: "power4.inOut" })
          .fromTo(incoming, { yPercent: 100 }, { yPercent: 0, duration: 1.5, ease: "power4.out" }, "<0.5");
      } else {
        const tl = gsap.timeline({ delay: 0.5 });
        tl.to(incoming, { yPercent: -100, duration: 1, ease: "power2.out" })
          .fromTo(out, { yPercent: 100 }, { yPercent: 0, duration: 0.5, ease: "power2.out" }, "<0.5");
      }
      previousWasCategory.current = inCategory;
    },
    { scope: root, dependencies: [inCategory] },
  );

  return (
    <header ref={root} className="l-header">
      <div className="l-header__inner">
        <h1>
          <TransitionLink href="/" aria-label="photoyoshi" className="block">
            <Logo className="text-ink" />
          </TransitionLink>
        </h1>
        <nav>
          <TransitionLink href="/" className={navLink({ current: onHome })} data-nav="work">
            <span className="o">
              <span className="t n">Work</span>
            </span>
          </TransitionLink>
          <span className="fs-s cm">,&nbsp;</span>
          <TransitionLink href="/about" className={navLink({ current: onAbout })} data-nav="about">
            <span className="o">
              <span className="t n">About</span>
            </span>
          </TransitionLink>
          <TransitionLink href="/" className="c-link__text fs-s --c">
            <span className="o">
              <span className="t c">Close</span>
            </span>
          </TransitionLink>
        </nav>
      </div>
    </header>
  );
}
