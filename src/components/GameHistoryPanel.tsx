import { useState } from "react";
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

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-4 gap-1.5 rounded-xl bg-subtle p-2.5 text-center">
        {stats.map((stat) => (
          <div key={stat.label}>
            <div className="text-[10px] text-ink-muted">{stat.label}</div>
            <div className={cn("font-mono text-sm font-bold", STAT_TONE[stat.tone ?? "default"])}>
              {stat.value}
            </div>
          </div>
        ))}
      </div>

      {/* Fixed h-8 header so toggling Confirm never shifts dialog height */}
      <div className="flex h-8 items-center justify-between gap-2 text-xs">
        <span className="shrink-0 font-semibold tracking-wide text-ink-muted uppercase">
          Recent Games
        </span>
        {items.length > 0 && !confirmingClear && (
          <button
            type="button"
            onClick={() => setConfirmingClear(true)}
            className="inline-flex h-7 shrink-0 cursor-pointer items-center rounded-md px-2 text-[11px] font-medium whitespace-nowrap text-ink-muted hover:bg-subtle hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
          >
            Clear All
          </button>
        )}
        {items.length > 0 && confirmingClear && (
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setConfirmingClear(false);
                onClearAll();
              }}
              className="inline-flex h-7 shrink-0 cursor-pointer items-center rounded-md bg-red-600 px-2 text-[11px] font-semibold whitespace-nowrap text-white hover:bg-red-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
            >
              Confirm
            </button>
            <button
              type="button"
              onClick={() => setConfirmingClear(false)}
              className="inline-flex h-7 shrink-0 cursor-pointer items-center rounded-md px-2 text-[11px] font-medium whitespace-nowrap text-ink-secondary hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
            >
              Cancel
            </button>
          </div>
        )}
      </div>

      {items.length === 0 ? (
        <p className="rounded-xl border border-dashed border-line-strong py-8 text-center text-xs text-ink-muted">
          {emptyMessage}
        </p>
      ) : (
        <ul className="flex max-h-[50dvh] flex-col gap-1.5 overflow-y-auto pr-2 [scrollbar-gutter:stable] lg:max-h-none lg:overflow-visible lg:pr-0">
          {items.map((item) => (
            <li key={item.id} className="min-w-0">
              <button
                type="button"
                onClick={() => onSelectItem(item.id)}
                className="flex w-full min-w-0 cursor-pointer items-center justify-between gap-2 rounded-xl border border-line bg-subtle px-3 py-2 text-left text-xs transition-colors hover:bg-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
              >
                <div className="min-w-0 flex-1">
                  <div className="truncate font-semibold text-ink">{item.title}</div>
                  <div className="truncate font-mono text-[11px] text-ink-muted">
                    {item.subtitle}
                  </div>
                </div>
                <span className="shrink-0 text-[11px] font-semibold text-brand-ink">
                  {item.actionLabel}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
