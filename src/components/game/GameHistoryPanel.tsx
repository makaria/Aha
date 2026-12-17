import { useEffect, useId, useRef, useState } from "react";
import { useT } from "@/i18n/react";
import { cn } from "@/lib";

export interface HistoryStatItem {
  label: string;
  value: string | number;
  tone?: "default" | "brand" | "warn";
}

export interface HistoryListItem {
  id: number;
  title: string;
  subtitle: string;
  actionLabel: string;
  /** Renders a non-interactive row (e.g. legacy entries that cannot be replayed). */
  disabled?: boolean;
}

export interface GameHistoryPanelProps {
  stats: readonly HistoryStatItem[];
  items: readonly HistoryListItem[];
  emptyMessage: string;
  onSelectItem: (id: number) => void;
  onClearAll: () => void;
}

const STAT_TONE: Record<NonNullable<HistoryStatItem["tone"]>, string> = {
  default: "text-ink",
  brand: "text-brand-ink",
  warn: "text-warn-ink",
};

/**
 * Shared game history panel centralizing:
 * - 4-column summary stat card
 * - Fixed `h-8` inline `Clear All` -> `Confirm / Cancel` row (zero dialog height jump)
 * - Safari-safe `[scrollbar-gutter:stable] pr-2` scrollable list
 */
export function GameHistoryPanel({
  stats,
  items,
  emptyMessage,
  onSelectItem,
  onClearAll,
}: GameHistoryPanelProps) {
  const [confirmingClear, setConfirmingClear] = useState(false);
  const headingId = useId();
  const confirmRef = useRef<HTMLButtonElement | null>(null);
  const clearRef = useRef<HTMLButtonElement | null>(null);
  const wasConfirmingRef = useRef(false);
  const t = useT();

  useEffect(() => {
    if (confirmingClear) {
      confirmRef.current?.focus();
    } else if (wasConfirmingRef.current) {
      clearRef.current?.focus();
    }
    wasConfirmingRef.current = confirmingClear;
  }, [confirmingClear]);

  return (
    <div
      className="flex flex-col gap-3"
      onKeyDown={(e) => {
        if (e.key === "Escape" && confirmingClear) {
          e.preventDefault();
          e.stopPropagation();
          setConfirmingClear(false);
        }
      }}
    >
      <dl className="grid grid-cols-4 gap-1.5 rounded-xl bg-subtle p-2.5 text-center">
        {stats.map((stat) => (
          <div key={stat.label}>
            <dt className="text-[10px] text-ink-muted">{stat.label}</dt>
            <dd className={cn("font-mono text-sm font-bold", STAT_TONE[stat.tone ?? "default"])}>
              {stat.value}
            </dd>
          </div>
        ))}
      </dl>

      {/* Fixed h-8 header so toggling Confirm never shifts dialog height */}
      <div className="flex h-8 items-center justify-between gap-2 text-xs">
        <h3
          id={headingId}
          className="shrink-0 font-semibold tracking-wide text-ink-muted uppercase"
        >
          {t("app.history.recentGames")}
        </h3>
        {items.length > 0 && !confirmingClear && (
          <button
            ref={clearRef}
            type="button"
            onClick={() => setConfirmingClear(true)}
            className="inline-flex h-7 shrink-0 cursor-pointer items-center rounded-md px-2 text-[11px] font-medium whitespace-nowrap text-ink-muted hover:bg-subtle hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
          >
            {t("app.history.clearAll")}
          </button>
        )}
        {items.length > 0 && confirmingClear && (
          <div
            role="group"
            aria-label={t("app.history.confirmClearLabel")}
            className="flex shrink-0 items-center gap-1.5"
          >
            <button
              ref={confirmRef}
              type="button"
              onClick={() => {
                setConfirmingClear(false);
                onClearAll();
              }}
              className="inline-flex h-7 shrink-0 cursor-pointer items-center rounded-md bg-red-600 px-2 text-[11px] font-semibold whitespace-nowrap text-white hover:bg-red-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
            >
              {t("app.history.confirmClear")}
            </button>
            <button
              type="button"
              onClick={() => setConfirmingClear(false)}
              className="inline-flex h-7 shrink-0 cursor-pointer items-center rounded-md px-2 text-[11px] font-medium whitespace-nowrap text-ink-secondary hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
            >
              {t("app.history.cancelClear")}
            </button>
          </div>
        )}
      </div>

      {items.length === 0 ? (
        <p className="rounded-xl border border-dashed border-line-strong py-8 text-center text-xs text-ink-muted">
          {emptyMessage}
        </p>
      ) : (
        <ul aria-labelledby={headingId} className="flex flex-col gap-1.5">
          {items.map((item) => {
            const rowClassName =
              "flex w-full min-w-0 items-center justify-between gap-2 rounded-xl border border-line bg-subtle px-3 py-2 text-left text-xs";
            const rowBody = (
              <>
                <div className="min-w-0 flex-1">
                  <div className="truncate font-semibold text-ink">{item.title}</div>
                  <div className="truncate font-mono text-[11px] text-ink-muted">
                    {item.subtitle}
                  </div>
                </div>
                <span
                  className={cn(
                    "shrink-0 text-[11px] font-semibold",
                    item.disabled ? "text-ink-muted" : "text-brand-ink",
                  )}
                >
                  {item.actionLabel}
                </span>
              </>
            );
            return (
              <li key={item.id} className="min-w-0">
                {item.disabled ? (
                  <div className={cn(rowClassName, "opacity-70")}>{rowBody}</div>
                ) : (
                  <button
                    type="button"
                    onClick={() => onSelectItem(item.id)}
                    className={cn(
                      rowClassName,
                      "cursor-pointer transition-colors hover:bg-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand",
                    )}
                  >
                    {rowBody}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
