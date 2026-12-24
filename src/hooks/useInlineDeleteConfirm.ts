import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Manages inline per-item delete confirmation state with automatic focus movement to Confirm
 * and focus restoration back to the item's Delete trigger on cancel (or cleared on confirm).
 */
export function useInlineDeleteConfirm<TId extends string | number>() {
  const [confirmDeleteId, setConfirmDeleteId] = useState<TId | null>(null);
  const confirmRef = useRef<HTMLButtonElement | null>(null);
  const triggerRefs = useRef<Partial<Record<TId, HTMLButtonElement | null>>>({});
  const previousConfirmIdRef = useRef<TId | null>(null);

  useEffect(() => {
    if (confirmDeleteId !== null) {
      confirmRef.current?.focus();
    } else if (previousConfirmIdRef.current !== null) {
      triggerRefs.current[previousConfirmIdRef.current]?.focus();
    }
    previousConfirmIdRef.current = confirmDeleteId;
  }, [confirmDeleteId]);

  const clearAfterDelete = useCallback(() => {
    previousConfirmIdRef.current = null;
    setConfirmDeleteId(null);
  }, []);

  const setTriggerRef = useCallback((id: TId) => {
    return (el: HTMLButtonElement | null) => {
      triggerRefs.current[id] = el;
    };
  }, []);

  return {
    confirmDeleteId,
    setConfirmDeleteId,
    confirmRef,
    clearAfterDelete,
    setTriggerRef,
  };
}
