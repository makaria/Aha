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
  onDeleteItem: (id: number) => void;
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
  onDeleteItem,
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
              <li key={item.id} className="flex min-w-0 items-stretch gap-1">
                {item.disabled ? (
                  <div className={cn(rowClassName, "min-w-0 flex-1 opacity-70")}>{rowBody}</div>
                ) : (
                  <button
                    type="button"
                    onClick={() => onSelectItem(item.id)}
                    className={cn(
                      rowClassName,
                      "min-w-0 flex-1 cursor-pointer transition-colors hover:bg-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand",
                    )}
                  >
                    {rowBody}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onDeleteItem(item.id)}
                  aria-label={`${t("app.history.deleteEntry")}: ${item.title}`}
                  title={t("app.history.deleteEntry")}
                  className="inline-flex w-8 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-line bg-subtle text-ink-muted transition-colors hover:bg-hover hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                >
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 20 20"
                    fill="currentColor"
                    className="h-3.5 w-3.5"
                  >
                    <path
                      fillRule="evenodd"
                      d="M8.75 1A2.75 2.75 0 006 3.75v.443c-.795.077-1.584.176-2.365.298a.75.75 0 10.23 1.482l.149-.022.841 10.518A2.75 2.75 0 007.596 19h4.807a2.75 2.75 0 002.742-2.53l.841-10.52.149.023a.75.75 0 00.23-1.482A41.03 41.03 0 0014 4.193V3.75A2.75 2.75 0 0011.25 1h-2.5zM10 4c.84 0 1.673.025 2.5.075V3.75c0-.69-.56-1.25-1.25-1.25h-2.5c-.69 0-1.25.56-1.25 1.25v.325C8.327 4.025 9.16 4 10 4zM8.58 7.72a.75.75 0 00-1.5.06l.3 7.5a.75.75 0 101.5-.06l-.3-7.5zm4.34.06a.75.75 0 10-1.5-.06l-.3 7.5a.75.75 0 101.5.06l.3-7.5z"
                      clipRule="evenodd"
                    />
                  </svg>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
