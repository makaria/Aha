import { ReplayBar } from "@/components";

export interface MineSweeperReplayBarProps {
  cursor: number;
  totalMoves: number;
  replayKey: string;
  onSeekStep: (step: number) => void;
}

/**
 * Step-by-step replay scrubber bar directly under the Mine Sweeper play strip.
 */
export function MineSweeperReplayBar({
  cursor,
  totalMoves,
  replayKey,
  onSeekStep,
}: MineSweeperReplayBarProps) {
  const stepIntervalMs = totalMoves > 120 ? 200 : totalMoves > 60 ? 260 : 340;

  return (
    <ReplayBar
      cursor={cursor}
      totalMoves={totalMoves}
      replayKey={replayKey}
      stepIntervalMs={stepIntervalMs}
      accentClassName="accent-brand"
      counterMinWidthClassName="min-w-[38px]"
      onSeekStep={onSeekStep}
      className="max-w-2xl"
    />
  );
}
