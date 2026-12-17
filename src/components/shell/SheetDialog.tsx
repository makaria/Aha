import { useEffect, useId, useRef, type ReactNode } from "react";
import { useT } from "@/i18n/react";
import { cn } from "@/lib";
import { Button } from "../primitives/Button";

export interface SheetDialogProps {
  open: boolean;
  id?: string;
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
  id,
  title,
  onClose,
  children,
  size = "md",
  mobileOnly = true,
}: SheetDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();
  const t = useT();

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
      id={id}
      aria-labelledby={titleId}
      {...({ closedby: "any" } as Record<string, string>)}
      onClose={() => {
        if (open) onClose();
      }}
      className={cn(
        "m-auto mb-0 max-h-[85dvh] w-full max-w-none overflow-hidden rounded-t-2xl bg-surface p-0 text-ink shadow-xl sm:mb-auto sm:rounded-2xl",
        SIZE_CLASSES[size],
        mobileOnly && "lg:hidden",
      )}
    >
      <div className="flex max-h-[85dvh] flex-col">
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-line px-5 py-4">
          <h2 id={titleId} className="text-base font-bold text-ink">
            {title}
          </h2>
          <Button
            variant="ghost"
            className="min-h-9 shrink-0 px-2.5 py-1 text-xs"
            onClick={onClose}
          >
            {t("app.dialog.close")}
          </Button>
        </div>
        <div
          key={open ? "open" : "closed"}
          data-sheet-scroll=""
          role="region"
          aria-labelledby={titleId}
          tabIndex={0}
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-4 pb-6 [scrollbar-gutter:stable] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand sm:pb-5"
        >
          {open ? children : null}
        </div>
      </div>
    </dialog>
  );
}
