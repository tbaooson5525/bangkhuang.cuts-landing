import { cn } from "@/lib/cn";

/** Small crosshair mark. Pass `mode` for the home-page grid/full variants. */
export function Scope({ className, mode }: { className?: string; mode?: "grid" | "full" }) {
  return (
    <div className={cn("c-scope", mode && `--${mode}`, className)} aria-hidden="true">
      <span className="l l1" />
      <span className="l l2" />
      <span className="l l3" />
      <span className="l l4" />
    </div>
  );
}
