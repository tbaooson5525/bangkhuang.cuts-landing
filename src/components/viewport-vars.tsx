"use client";

import { useEffect } from "react";

/** Keeps `--vh` equal to 1% of the real (mobile-safe) viewport height. */
export function ViewportVars() {
  useEffect(() => {
    const set = () => document.documentElement.style.setProperty("--vh", `${window.innerHeight * 0.01}px`);
    set();
    window.addEventListener("resize", set);
    return () => window.removeEventListener("resize", set);
  }, []);
  return null;
}
