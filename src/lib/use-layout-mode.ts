import { useEffect, useState } from "react";
import { layoutKey } from "./device";

/**
 * Returns the current layout key ("narrow-portrait-touch", ...), or null until
 * the client has mounted. Changes are debounced so a window drag only triggers
 * one rebuild once it settles.
 */
export function useLayoutMode() {
  const [mode, setMode] = useState<string | null>(null);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const read = () => setMode(layoutKey());
    const schedule = () => {
      clearTimeout(timer);
      timer = setTimeout(read, 200);
    };
    read();
    window.addEventListener("resize", schedule);
    window.addEventListener("orientationchange", schedule);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("resize", schedule);
      window.removeEventListener("orientationchange", schedule);
    };
  }, []);

  return mode;
}
