import { useEffect, useRef, useState } from "react";
import { Button } from "@/components";
import type { LavaFountainHistoryRecord } from "../../engine";

export interface HistoryPanelProps {
  history: LavaFountainHistoryRecord[];
  onClearHistory: () => Promise<void>;
  onReplaySeed: (record: LavaFountainHistoryRecord) => void;
}

export function HistoryPanel({ history, onClearHistory, onReplaySeed }: HistoryPanelProps) {
  const [confirmClear, setConfirmClear] = useState(false);
  const confirmRef = useRef<HTMLButtonElement | null>(null);
  const clearRef = useRef<HTMLButtonElement | null>(null);
  const wasConfirmingRef = useRef(false);

  useEffect(() => {
    if (confirmClear) {
      confirmRef.current?.focus();
    } else if (wasConfirmingRef.current) {
      clearRef.current?.focus();
    }
    wasConfirmingRef.current = confirmClear;
  }, [confirmClear]);

  return (
    <div
      className="flex flex-col gap-3 text-xs"
      onKeyDown={(e) => {
        if (e.key === "Escape" && confirmClear) {
          e.preventDefault();
          e.stopPropagation();
          setConfirmClear(false);
        }
      }}
    >
      <div className="flex h-8 items-center justify-between">
        <span className="font-semibold text-ink-secondary">
          {history.length} {history.length === 1 ? "victory" : "victories"} recorded
        </span>
        {history.length > 0 &&
          (confirmClear ? (
            <div
              role="group"
              aria-label="Confirm clear history"
              className="flex items-center gap-1.5"
            >
              <Button
                ref={confirmRef}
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
              ref={clearRef}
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
        <ul className="flex flex-col gap-2">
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
                    aria-label={`Replay ${item.rows} by ${item.cols} ${item.topology}${item.wrap ? " wrap-around" : ""} ${item.mode} board, ${item.moves} moves`}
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
