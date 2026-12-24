import { useEffect, useId, useRef, useState } from "react";

/**
 * Manages a native `popover="auto"` element's `id`, `ref`, and synchronized `open` state
 * via the DOM `toggle` event.
 */
export function usePopoverState<T extends HTMLElement = HTMLDivElement>() {
  const popoverId = useId();
  const popoverRef = useRef<T | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const el = popoverRef.current;
    if (!el) return;
    const onToggle = (event: Event) => {
      setOpen((event as ToggleEvent).newState === "open");
    };
    el.addEventListener("toggle", onToggle);
    return () => el.removeEventListener("toggle", onToggle);
  }, []);

  return { popoverId, popoverRef, open };
}
