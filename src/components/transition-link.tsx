"use client";

import type { AnchorHTMLAttributes, MouseEvent } from "react";
import Link from "next/link";
import { useTransition } from "./transition-provider";

type Props = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & { href: string };

/** `next/link` that plays the page wipe before routing. */
export function TransitionLink({ href, onClick, children, ...rest }: Props) {
  const { navigate } = useTransition();

  const handle = (e: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(e);
    if (e.defaultPrevented) return;
    // let the browser handle new-tab / modified clicks
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    navigate(href);
  };

  return (
    <Link href={href} onClick={handle} {...rest}>
      {children}
    </Link>
  );
}
