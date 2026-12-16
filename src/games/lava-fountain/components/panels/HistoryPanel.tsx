import { useState } from "react";
import { Button } from "@/components";
import type { LavaFountainHistoryRecord } from "../../engine";

export interface HistoryPanelProps {
  history: LavaFountainHistoryRecord[];
  onClearHistory: () => Promise<void>;
  onReplaySeed: (record: LavaFountainHistoryRecord) => void;
}

export function HistoryPanel({ history, onClearHistory, onReplaySeed }: HistoryPanelProps) {
  const [confirmClear, setConfirmClear] = useState(false);

  return (
    <div className="flex flex-col gap-3 text-xs">
      <div className="flex h-8 items-center justify-between">
        <span className="font-semibold text-ink-secondary">
          {history.length} {history.length === 1 ? "victory" : "victories"} recorded
        </span>
        {history.length > 0 &&
          (confirmClear ? (
            <div className="flex items-center gap-1.5">
              <Button
                variant="secondary"
                className="min-h-8 border-warn-line bg-warn-soft px-2.5 py-1 text-xs text-warn-ink sm:min-h-0"
                onClick={() => {
                  void onClearHistory();
                  setConfirmClear(false);
                }}
              >
                Confirm
              </Button>
              <Button
                variant="ghost"
                className="min-h-8 px-2.5 py-1 text-xs sm:min-h-0"
                onClick={() => setConfirmClear(false)}
              >
                Cancel
              </Button>
            </div>
          ) : (
            <Button
              variant="ghost"
              className="min-h-8 px-2.5 py-1 text-xs sm:min-h-0"
              onClick={() => setConfirmClear(true)}
            >
              Clear History
            </Button>
          ))}
      </div>

      {history.length === 0 ? (
        <p className="rounded-xl border border-dashed border-line p-6 text-center text-ink-muted">
          Extinguish all Fire Totems to record your first Shamanic victory.
        </p>
      ) : (
        <ul className="flex max-h-80 flex-col gap-2 overflow-y-auto pr-2 [scrollbar-gutter:stable] lg:max-h-none lg:overflow-visible lg:pr-0">
          {history.map((item) => {
            const parText =
              item.parMoves !== null
                ? item.moves <= item.parMoves
                  ? "Optimal!"
                  : `Par ${item.parMoves}`
                : "";
            return (
              <li
                key={item.id}
                className="flex items-center justify-between rounded-xl border border-line bg-surface px-3 py-2.5"
              >
                <div>
                  <div className="font-semibold text-ink">
                    {item.rows}×{item.cols} · {item.topology}
                    {item.wrap ? " (wrap)" : ""} ·{" "}
                    <span className="capitalize text-brand-ink">{item.mode}</span>
                  </div>
                  <div className="mt-0.5 text-[11px] text-ink-muted">
                    {item.moves} moves {parText ? `(${parText})` : ""} ·{" "}
                    {(item.elapsedMs / 1000).toFixed(1)}s
                  </div>
                </div>
                {(item.mode === "daily" ||
                  (item.mode === "campaign" && Boolean(item.campaignId)) ||
                  (item.mode === "random" && (item.seed > 0 || Boolean(item.boardHex)))) && (
                  <Button
                    variant="secondary"
                    className="min-h-8 px-2.5 py-1 text-xs sm:min-h-0"
                    onClick={() => onReplaySeed(item)}
                  >
                    Replay
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
