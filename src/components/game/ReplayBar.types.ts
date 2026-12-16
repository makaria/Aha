export interface ReplayBarProps {
  cursor: number;
  totalMoves: number;
  /** Unique key for the current game/replay so playback stops automatically when switching games. */
  replayKey: string;
  stepIntervalMs?: number;
  onSeekStep: (step: number) => void;
  className?: string;
}
