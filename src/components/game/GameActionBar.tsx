import type { ReactNode } from "react";
import { cn } from "@/lib";

export interface GameActionBarProps {
  left?: ReactNode;
  center?: ReactNode;
  right?: ReactNode;
  footer?: ReactNode;
  rightClassName?: string;
  className?: string;
}

/**
 * Shared full-width action strip directly under the game board,
 * ensuring consistent height, border, padding, and responsive alignment across all games.
 */
export function GameActionBar({
  left,
  center,
  right,
  footer,
  rightClassName,
  className,
}: GameActionBarProps) {
  return (
    <div
      data-game-slot="action-bar"
      className={cn(
        "flex w-full flex-col gap-2 rounded-xl border border-line bg-surface px-3 py-2 text-xs text-ink-secondary shadow-xs",
        className,
      )}
    >
      <div
        className={cn(
          "flex flex-wrap items-center justify-between gap-2",
          Boolean(center) && "sm:flex-nowrap",
        )}
      >
        {center ? (
          <>
            {left && (
              <div className="order-1 flex shrink-0 flex-wrap items-center gap-1.5">{left}</div>
            )}
            <div className="order-3 w-full min-w-0 text-center text-[11px] leading-snug sm:order-2 sm:w-auto sm:flex-1 sm:px-2 sm:text-left">
              {center}
            </div>
            {right && (
              <div
                className={cn(
                  "order-2 flex shrink-0 flex-wrap items-center gap-1.5 sm:order-3",
                  rightClassName,
                )}
              >
                {right}
              </div>
            )}
          </>
        ) : (
          <>
            {left && <div className="flex flex-wrap items-center gap-1.5">{left}</div>}
            {right && (
              <div className={cn("flex flex-wrap items-center gap-1.5", rightClassName)}>
                {right}
              </div>
            )}
          </>
        )}
      </div>

      {footer}
    </div>
  );
}
