import type { ReactNode } from "react";

export interface ReplayBarProps {
  cursor: number;
  totalMoves: number;
  /** Unique key for the current game/replay so playback stops automatically when switching games. */
  replayKey: string;
  stepIntervalMs?: number;
  accentClassName?: string;
  counterMinWidthClassName?: string;
  onSeekStep: (step: number) => void;
  leftSlot?: ReactNode;
  rightSlot?: ReactNode;
  className?: string;
}
