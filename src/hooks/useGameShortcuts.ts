import { useEffect, useRef } from "react";

/**
 * Shared global keyboard-shortcut listener with automatic guards for:
 * - Modifier keys (Cmd/Ctrl/Alt)
 * - Editable inputs (input, textarea, select, contentEditable)
 * - Open native modal `<dialog>` or `[popover]` overlays
 */
export function useGameShortcuts(keyMap: Record<string, () => void>): void {
  const keyMapRef = useRef(keyMap);
  keyMapRef.current = keyMap;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (
        document.querySelector(
          'dialog:modal, [popover="auto"]:popover-open, [popover=""]:popover-open',
        )
      ) {
        return;
      }

      const handler = keyMapRef.current[e.key.toLowerCase()];
      if (handler) {
        e.preventDefault();
        handler();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
}
