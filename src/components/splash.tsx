import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Scope } from "./scope";

const TITLE = "Photoyoshi".split("");

interface SplashProps {
  imageSrc: string | null;
  text: ReactNode;
  className?: string;
}

/**
 * Full-screen intro / outro panel. The title is rendered twice ("in" and
 * "out" rows) so the letters can roll upward like a slot-machine reel.
 */
export function Splash({ imageSrc, text, className }: SplashProps) {
  return (
    <div className={cn("l-splash", className)}>
      <div className="l-splash__bg" />
      <div className="l-splash__front">
        <div className="l-splash__front-wrap">
          <div className="l-splash__front-inner">
            <div className="l-splash__front--image">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {imageSrc ? <img src={imageSrc} alt="" /> : null}
            </div>
          </div>
        </div>
      </div>
      <div className="l-splash__back">
        <div className="l-splash__title">
          <h1 className="fs-xxl u-upper">
            <div className="in">
              {TITLE.map((c, i) => (
                <span key={i}>{c}</span>
              ))}
            </div>
            <div className="out">
              {TITLE.map((c, i) => (
                <span key={i}>{c}</span>
              ))}
            </div>
          </h1>
        </div>
        <div className="l-splash__middle">
          <Scope mode="grid" />
          <Scope mode="grid" />
        </div>
        <div className="l-splash__bottom">
          <div className="l-splash__tag">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/assets/img/tag.svg" alt="" />
          </div>
          <p className="l-splash__text fs-s">{text}</p>
          <p className="l-splash__loader fs-l">
            <span className="l-splash__num">0</span>
          </p>
        </div>
      </div>
    </div>
  );
}
