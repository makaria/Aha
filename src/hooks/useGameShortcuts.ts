import { useEffect, useRef } from "react";

export interface GameShortcutOptions {
  /** Allow players to disable single-letter shortcuts (they conflict with screen-reader quick-nav). */
  enabled?: boolean;
}

/**
 * Shared global keyboard-shortcut listener with automatic guards for:
 * - Opt-out via `options.enabled` (exposed in Settings)
 * - Modifier/Shift keys and key auto-repeat
 * - Editable inputs (input, textarea, select, contentEditable)
 * - Open native modal `<dialog>` or `[popover]` overlays
 */
export function useGameShortcuts(
  keyMap: Record<string, () => void>,
  options: GameShortcutOptions = {},
): void {
  const enabled = options.enabled ?? true;
  const keyMapRef = useRef(keyMap);
  keyMapRef.current = keyMap;

  useEffect(() => {
    if (!enabled) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || e.repeat) return;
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
  }, [enabled]);
}
