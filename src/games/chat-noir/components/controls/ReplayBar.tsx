import { useEffect, useState } from "react";
import { Button } from "@/components";
import type { ShareMode } from "@/hooks/useClipboardShare";
import { ShareMenu } from "./ShareMenu";

export interface ReplayBarProps {
  cursor: number;
  totalMoves: number;
  canHint: boolean;
  onUndo: () => void;
  onHint: () => void;
  onSeekStep: (step: number) => void;
  getShareText: (mode: ShareMode) => string;
}

/**
 * Unified move & timeline bar directly under the board:
 * Undo (and optional Hint) on the left, Replay scrubber in the center, and desktop Share menu on the right.
 */
export function ReplayBar({
  cursor,
  totalMoves,
  canHint,
  onUndo,
  onHint,
  onSeekStep,
  getShareText,
}: ReplayBarProps) {
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (!playing) return;
    if (cursor >= totalMoves) {
      setPlaying(false);
      return;
    }
    const id = window.setTimeout(() => {
      onSeekStep(cursor + 1);
    }, 320);
    return () => window.clearTimeout(id);
  }, [playing, cursor, totalMoves, onSeekStep]);

  const togglePlay = () => {
    if (playing) {
      setPlaying(false);
      return;
    }
    if (cursor >= totalMoves) {
      onSeekStep(0);
    }
    setPlaying(true);
  };

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface px-2.5 py-1.5 text-xs text-ink-secondary shadow-xs sm:flex-nowrap">
      {/* Undo & Hint sit cleanly with timeline controls */}
      <div className="flex shrink-0 items-center gap-1">
        <Button
          variant="secondary"
          className="min-h-9 px-2.5 py-1 text-xs sm:min-h-0"
          onClick={() => {
            setPlaying(false);
            onUndo();
          }}
          disabled={cursor === 0}
        >
          Undo
        </Button>
        <Button
          variant="secondary"
          className="min-h-9 px-2.5 py-1 text-xs sm:min-h-0"
          onClick={onHint}
          disabled={!canHint}
          title="Highlight a recommended wall to block Neko"
        >
          Hint
        </Button>
      </div>

      {/* Replay scrubber (active once at least 1 move is played) */}
      {totalMoves > 0 ? (
        <div className="flex w-full min-w-0 items-center gap-1.5 sm:w-auto sm:flex-1">
          <div className="flex shrink-0 items-center gap-0.5">
            <Button
              variant="ghost"
              className="max-sm:hidden px-1.5 py-1 text-xs"
              disabled={cursor === 0}
              onClick={() => {
                setPlaying(false);
                onSeekStep(0);
              }}
              aria-label="First step"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 16 16"
                fill="currentColor"
                className="h-3.5 w-3.5"
              >
                <path d="M3.5 3a.75.75 0 00-.75.75v8.5a.75.75 0 001.5 0v-8.5A.75.75 0 003.5 3zm9.22.64a.75.75 0 00-1.15-.63l-6 4.25a.75.75 0 000 1.24l6 4.25a.75.75 0 001.18-.62V3.64z" />
              </svg>
            </Button>
            <Button
              variant="ghost"
              className="min-h-9 min-w-9 px-1.5 py-1 text-xs sm:min-h-0 sm:min-w-0"
              disabled={cursor === 0}
              onClick={() => {
                setPlaying(false);
                onSeekStep(cursor - 1);
              }}
              aria-label="Previous step"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 16 16"
                fill="currentColor"
                className="h-3.5 w-3.5"
              >
                <path d="M10.72 3.64a.75.75 0 00-1.15-.63l-5.5 4.25a.75.75 0 000 1.24l5.5 4.25a.75.75 0 001.18-.62V3.64z" />
              </svg>
            </Button>
            <Button
              variant={playing ? "primary" : "secondary"}
              className="min-h-9 min-w-9 px-2 py-1 text-xs sm:min-h-0 sm:min-w-0 sm:px-2 sm:py-1.5"
              onClick={togglePlay}
              aria-label={playing ? "Pause replay" : "Play replay"}
            >
              {playing ? (
                <svg
                  aria-hidden="true"
                  viewBox="0 0 16 16"
                  fill="currentColor"
                  className="h-3.5 w-3.5"
                >
                  <path d="M4.5 3a1 1 0 00-1 1v8a1 1 0 001 1h1.5a1 1 0 001-1V4a1 1 0 00-1-1H4.5zm5.5 0a1 1 0 00-1 1v8a1 1 0 001 1h1.5a1 1 0 001-1V4a1 1 0 00-1-1H10z" />
                </svg>
              ) : (
                <svg
                  aria-hidden="true"
                  viewBox="0 0 16 16"
                  fill="currentColor"
                  className="h-3.5 w-3.5"
                >
                  <path d="M4.25 3.64a.75.75 0 011.15-.63l6.5 4.25a.75.75 0 010 1.24l-6.5 4.25a.75.75 0 01-1.15-.62V3.64z" />
                </svg>
              )}
            </Button>
          </div>

          <input
            type="range"
            aria-label="Replay step scrubber"
            min={0}
            max={totalMoves}
            value={cursor}
            onChange={(e) => {
              setPlaying(false);
              onSeekStep(Number(e.target.value));
            }}
            className="h-2 min-w-0 flex-1 cursor-pointer accent-emerald-600"
          />

          <span className="min-w-[34px] shrink-0 text-center font-mono text-[11px] font-medium">
            {cursor}/{totalMoves}
          </span>

          <div className="flex shrink-0 items-center gap-0.5">
            <Button
              variant="ghost"
              className="min-h-9 min-w-9 px-1.5 py-1 text-xs sm:min-h-0 sm:min-w-0"
              disabled={cursor === totalMoves}
              onClick={() => {
                setPlaying(false);
                onSeekStep(cursor + 1);
              }}
              aria-label="Next step"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 16 16"
                fill="currentColor"
                className="h-3.5 w-3.5"
              >
                <path d="M5.28 3.64a.75.75 0 011.15-.63l5.5 4.25a.75.75 0 010 1.24l-5.5 4.25a.75.75 0 01-1.18-.62V3.64z" />
              </svg>
            </Button>
            <Button
              variant="ghost"
              className="max-sm:hidden px-1.5 py-1 text-xs"
              disabled={cursor === totalMoves}
              onClick={() => {
                setPlaying(false);
                onSeekStep(totalMoves);
              }}
              aria-label="Latest step"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 16 16"
                fill="currentColor"
                className="h-3.5 w-3.5"
              >
                <path d="M12.5 3a.75.75 0 01.75.75v8.5a.75.75 0 01-1.5 0v-8.5a.75.75 0 01.75-.75zM3.28 3.64a.75.75 0 011.15-.63l6 4.25a.75.75 0 010 1.24l-6 4.25a.75.75 0 01-1.18-.62V3.64z" />
              </svg>
            </Button>
          </div>
        </div>
      ) : (
        <span className="flex-1 text-center text-[11px] text-ink-muted">
          Tap any open hex to place a wall
        </span>
      )}

      {/* Desktop Share menu (mobile has Share in its bottom dock) */}
      <div className="hidden shrink-0 items-center lg:flex">
        <span className="mr-1.5 h-4 w-px bg-line" aria-hidden="true" />
        <ShareMenu getShareText={getShareText} />
      </div>
    </div>
  );
}
