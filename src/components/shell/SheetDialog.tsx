import { useId, useRef, type ReactNode } from "react";
import { useNativeDialog } from "@/hooks/useNativeDialog";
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
  /** Lock dialog height to avoid layout jumps when switching tabs with different content lengths. */
  fixedHeight?: boolean;
  /** Omit top padding on the scroll region so a child `sticky top-0` header sits flush with zero overlap. */
  flushTop?: boolean;
}

const SIZE_CLASSES: Record<"md" | "lg", string> = {
  md: "sm:max-w-md",
  lg: "sm:max-w-lg",
};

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
  fixedHeight = false,
  flushTop = false,
}: SheetDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();
  const t = useT();

  useNativeDialog(dialogRef, open);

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
        fixedHeight && "h-[min(48rem,85dvh)]",
        SIZE_CLASSES[size],
        mobileOnly && "lg:hidden",
      )}
    >
      <div className={cn("flex max-h-[85dvh] flex-col", fixedHeight && "h-full")}>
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
          tabIndex={0}
          className={cn(
            "min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-6 [scrollbar-gutter:stable] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand sm:pb-5",
            !flushTop && "pt-4",
          )}
        >
          {open ? children : null}
        </div>
      </div>
    </dialog>
  );
}
