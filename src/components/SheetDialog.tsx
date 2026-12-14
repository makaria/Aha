import { useEffect, useId, useRef, type ReactNode } from "react";
import { cn } from "@/lib";
import { Button } from "./Button";

export interface SheetDialogProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  size?: "md" | "lg";
  mobileOnly?: boolean;
}

const SIZE_CLASSES: Record<"md" | "lg", string> = {
  md: "sm:max-w-md",
  lg: "sm:max-w-lg",
};

function isPointerOutsideDialog(e: PointerEvent, dialog: HTMLDialogElement): boolean {
  const rect = dialog.getBoundingClientRect();
  return (
    e.clientX < rect.left ||
    e.clientX > rect.right ||
    e.clientY < rect.top ||
    e.clientY > rect.bottom
  );
}

/**
 * Native modal `<dialog>` sheet with top-layer rendering, Esc/back-gesture dismissal,
 * light-dismiss via `closedby="any"` (with pointer fallback for Safari), and focus return.
 */
export function SheetDialog({
  open,
  title,
  onClose,
  children,
  size = "md",
  mobileOnly = true,
}: SheetDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  // Fallback light-dismiss for browsers without native `closedby="any"` (e.g. Safari).
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || "closedBy" in HTMLDialogElement.prototype) return;

    let pressedOutside = false;
    const onPointerDown = (e: PointerEvent) => {
      pressedOutside = isPointerOutsideDialog(e, dialog);
    };
    const onPointerUp = (e: PointerEvent) => {
      if (pressedOutside && isPointerOutsideDialog(e, dialog)) {
        dialog.close();
      }
      pressedOutside = false;
    };

    dialog.addEventListener("pointerdown", onPointerDown);
    dialog.addEventListener("pointerup", onPointerUp);
    return () => {
      dialog.removeEventListener("pointerdown", onPointerDown);
      dialog.removeEventListener("pointerup", onPointerUp);
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      {...({ closedby: "any" } as Record<string, string>)}
      onClose={() => {
        if (open) onClose();
      }}
      className={cn(
        "m-auto mb-0 max-h-[85dvh] w-full max-w-none overflow-y-auto rounded-t-2xl bg-surface px-5 pt-5 pb-6 text-ink shadow-xl sm:mb-auto sm:rounded-2xl sm:pb-5",
        SIZE_CLASSES[size],
        mobileOnly && "lg:hidden",
      )}
    >
      <div className="mb-4 flex items-center justify-between">
        <h2 id={titleId} className="text-base font-bold text-ink">
          {title}
        </h2>
        <Button variant="ghost" className="px-2 py-1 text-xs" onClick={onClose}>
          Close
        </Button>
      </div>
      {open ? children : null}
    </dialog>
  );
}
