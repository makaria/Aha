import { useEffect, useRef, useState } from "react";
import { useT } from "@/i18n/react";
import { cn } from "@/lib";
import { announce } from "@/lib/announcer";
import { Button } from "../primitives/Button";

export interface ReplayBarProps {
  cursor: number;
  totalMoves: number;
  /** Unique key for the current game/replay so playback stops automatically when switching games. */
  replayKey: string;
  stepIntervalMs?: number;
  onSeekStep: (step: number) => void;
  className?: string;
}

/**
 * Shared step-by-step replay scrubber bar with game-keyed playback state
 * so playback never leaks across game/history switches.
 */
export function ReplayBar({
  cursor,
  totalMoves,
  replayKey,
  stepIntervalMs,
  onSeekStep,
  className,
}: ReplayBarProps) {
  const t = useT();
  const [playState, setPlayState] = useState<{ key: string; playing: boolean }>({
    key: replayKey,
    playing: false,
  });
  const playing = playState.key === replayKey && playState.playing;
  const hasMoves = totalMoves > 0;
  const resolvedIntervalMs =
    stepIntervalMs ?? (totalMoves > 120 ? 200 : totalMoves > 60 ? 260 : 340);

  const setPlaying = (nextPlaying: boolean) => {
    setPlayState({ key: replayKey, playing: nextPlaying });
  };

  const lastAnnouncedRef = useRef(`${replayKey}:${cursor}`);
  useEffect(() => {
    const key = `${replayKey}:${cursor}`;
    if (lastAnnouncedRef.current === key) return;
    lastAnnouncedRef.current = key;
    if (playing || totalMoves === 0) return;
    announce(t("app.replay.stepAnnounce", { cursor, total: totalMoves }));
  }, [cursor, totalMoves, replayKey, playing, t]);

  useEffect(() => {
    if (!playing) return;
    if (cursor >= totalMoves) {
      setPlayState((prev) => (prev.playing ? { key: replayKey, playing: false } : prev));
      return;
    }
    const id = window.setTimeout(() => {
      onSeekStep(cursor + 1);
    }, resolvedIntervalMs);
    return () => window.clearTimeout(id);
  }, [playing, replayKey, cursor, totalMoves, resolvedIntervalMs, onSeekStep]);

  const togglePlay = () => {
    if (!hasMoves) return;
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
    <div
      data-game-slot="replay-bar"
      className={cn(
        "flex w-full items-center gap-1.5 rounded-xl border border-line bg-surface px-2.5 py-1.5 text-xs text-ink-secondary shadow-xs",
        className,
      )}
    >
      <div className="flex shrink-0 items-center gap-0.5">
        <Button
          variant="ghost"
          className="max-sm:hidden min-h-8 min-w-8 px-1.5 py-1 text-xs"
          disabled={cursor === 0}
          onClick={() => {
            setPlaying(false);
            onSeekStep(0);
          }}
          aria-label={t("app.replay.firstStep")}
        >
          <svg aria-hidden="true" viewBox="0 0 16 16" fill="currentColor" className="h-3.5 w-3.5">
            <path d="M3.5 3a.75.75 0 00-.75.75v8.5a.75.75 0 001.5 0v-8.5A.75.75 0 003.5 3zm9.22.64a.75.75 0 00-1.15-.63l-6 4.25a.75.75 0 000 1.24l6 4.25a.75.75 0 001.18-.62V3.64z" />
          </svg>
        </Button>
        <Button
          variant="ghost"
          className="min-h-9 min-w-9 px-1.5 py-1 text-xs"
          disabled={cursor === 0}
          onClick={() => {
            setPlaying(false);
            onSeekStep(cursor - 1);
          }}
          aria-label={t("app.replay.previousStep")}
        >
          <svg aria-hidden="true" viewBox="0 0 16 16" fill="currentColor" className="h-3.5 w-3.5">
            <path d="M10.72 3.64a.75.75 0 00-1.15-.63l-5.5 4.25a.75.75 0 000 1.24l5.5 4.25a.75.75 0 001.18-.62V3.64z" />
          </svg>
        </Button>
        <Button
          variant={playing ? "primary" : "secondary"}
          className="min-h-9 min-w-9 px-2 py-1 text-xs sm:px-2 sm:py-1.5"
          disabled={!hasMoves}
          onClick={togglePlay}
          aria-label={playing ? t("app.replay.pause") : t("app.replay.play")}
        >
          {playing ? (
            <svg aria-hidden="true" viewBox="0 0 16 16" fill="currentColor" className="h-3.5 w-3.5">
              <path d="M4.5 3a1 1 0 00-1 1v8a1 1 0 001 1h1.5a1 1 0 001-1V4a1 1 0 00-1-1H4.5zm5.5 0a1 1 0 00-1 1v8a1 1 0 001 1h1.5a1 1 0 001-1V4a1 1 0 00-1-1H10z" />
            </svg>
          ) : (
            <svg aria-hidden="true" viewBox="0 0 16 16" fill="currentColor" className="h-3.5 w-3.5">
              <path d="M4.25 3.64a.75.75 0 011.15-.63l6.5 4.25a.75.75 0 010 1.24l-6.5 4.25a.75.75 0 01-1.15-.62V3.64z" />
            </svg>
          )}
        </Button>
      </div>

      <input
        type="range"
        aria-label={t("app.replay.scrubber")}
        min={0}
        max={Math.max(1, totalMoves)}
        value={cursor}
        aria-valuetext={t("app.replay.stepValueText", { cursor, total: totalMoves })}
        disabled={!hasMoves}
        onChange={(e) => {
          setPlaying(false);
          onSeekStep(Number(e.target.value));
        }}
        className="h-6 min-w-0 flex-1 cursor-pointer accent-brand disabled:cursor-not-allowed disabled:opacity-50"
      />

      <span
        className={cn(
          "min-w-[38px] shrink-0 text-center font-mono text-[11px] font-medium tabular-nums",
          !hasMoves && "text-ink-muted",
        )}
      >
        {cursor}/{totalMoves}
      </span>

      <div className="flex shrink-0 items-center gap-0.5">
        <Button
          variant="ghost"
          className="min-h-9 min-w-9 px-1.5 py-1 text-xs"
          disabled={cursor === totalMoves}
          onClick={() => {
            setPlaying(false);
            onSeekStep(cursor + 1);
          }}
          aria-label={t("app.replay.nextStep")}
        >
          <svg aria-hidden="true" viewBox="0 0 16 16" fill="currentColor" className="h-3.5 w-3.5">
            <path d="M5.28 3.64a.75.75 0 011.15-.63l5.5 4.25a.75.75 0 010 1.24l-5.5 4.25a.75.75 0 01-1.18-.62V3.64z" />
          </svg>
        </Button>
        <Button
          variant="ghost"
          className="max-sm:hidden min-h-8 min-w-8 px-1.5 py-1 text-xs"
          disabled={cursor === totalMoves}
          onClick={() => {
            setPlaying(false);
            onSeekStep(totalMoves);
          }}
          aria-label={t("app.replay.latestStep")}
        >
          <svg aria-hidden="true" viewBox="0 0 16 16" fill="currentColor" className="h-3.5 w-3.5">
            <path d="M12.5 3a.75.75 0 01.75.75v8.5a.75.75 0 01-1.5 0v-8.5a.75.75 0 01.75-.75zM3.28 3.64a.75.75 0 011.15-.63l6 4.25a.75.75 0 010 1.24l-6 4.25a.75.75 0 01-1.18-.62V3.64z" />
          </svg>
        </Button>
      </div>
    </div>
  );
}
