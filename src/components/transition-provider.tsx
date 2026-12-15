"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, type ReactNode, type RefObject } from "react";
import { usePathname, useRouter } from "next/navigation";
import gsap from "gsap";
import { isNarrow } from "@/lib/device";

interface TransitionContextValue {
  /** Wipe the current page away, then route to `href`. */
  navigate: (href: string) => void;
  /** Resolves when the page that just mounted has finished sliding in. */
  whenReady: () => Promise<void>;
  isBusy: () => boolean;
  stageRef: RefObject<HTMLDivElement | null>;
}

const TransitionContext = createContext<TransitionContextValue | null>(null);

export function useTransition() {
  const ctx = useContext(TransitionContext);
  if (!ctx) throw new Error("useTransition must be used inside <TransitionProvider>");
  return ctx;
}

interface Deferred {
  promise: Promise<void>;
  resolve: () => void;
}

function deferred(): Deferred {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => (resolve = r));
  return { promise, resolve };
}

const html = () => document.documentElement;

/**
 * Page transition shell. The old page wipes upward (clip-path + slight lift),
 * the route changes, and the new page rises from below: the same gesture as
 * the original Barba transition, built on the App Router.
 */
export function TransitionProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const stageRef = useRef<HTMLDivElement>(null);
  const pending = useRef<Deferred | null>(null);
  const busy = useRef(false);
  const lastPath = useRef(pathname);
  const firstRender = useRef(true);

  const navigate = useCallback(
    (href: string) => {
      const stage = stageRef.current;
      if (!stage || busy.current) return;
      const target = href.split("#")[0].split("?")[0] || "/";
      if (target === pathname) return;

      busy.current = true;
      pending.current = deferred();
      html().classList.add("is-transition", "is-leaving");
      stage.style.willChange = "transform, clip-path";

      gsap.to(stage, {
        y: isNarrow() ? "-5vh" : "-10vh",
        clipPath: "inset(0vh 0vw 100vh 0vw)",
        duration: 1.1,
        ease: "expo.inOut",
        onComplete: () => router.push(href),
      });
    },
    [pathname, router],
  );

  // Slide the freshly mounted page in.
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    if (pathname === lastPath.current) return;
    lastPath.current = pathname;

    const stage = stageRef.current;
    if (!stage) return;
    const done = pending.current ?? (pending.current = deferred());
    busy.current = true;
    html().classList.add("is-transition");
    html().classList.remove("is-leaving");
    stage.style.willChange = "transform, clip-path";

    gsap.fromTo(
      stage,
      { y: "14vh", clipPath: "inset(100vh 0vw 0vh 0vw)" },
      {
        y: 0,
        clipPath: "inset(0vh 0vw 0vh 0vw)",
        duration: 1.4,
        ease: "expo.inOut",
        onComplete: () => {
          gsap.set(stage, { clearProps: "transform,clipPath,willChange" });
          html().classList.remove("is-transition");
          busy.current = false;
          pending.current = null;
          done.resolve();
        },
      },
    );
  }, [pathname]);

  const value = useMemo<TransitionContextValue>(
    () => ({
      navigate,
      whenReady: () => pending.current?.promise ?? Promise.resolve(),
      isBusy: () => busy.current,
      stageRef,
    }),
    [navigate],
  );

  return <TransitionContext.Provider value={value}>{children}</TransitionContext.Provider>;
}

/** The element that gets wiped / revealed between routes. */
export function TransitionStage({ children }: { children: ReactNode }) {
  const { stageRef } = useTransition();
  return (
    <div ref={stageRef} id="page-stage" className="fixed inset-0 z-0">
      {children}
    </div>
  );
}
