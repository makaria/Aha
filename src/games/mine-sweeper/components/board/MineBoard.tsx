import {
  CANVAS_CELL_THRESHOLD,
  type InteractionMode,
  type MineSweeperState,
  type SolverAnalysis,
  type SolverHint,
} from "../../engine";
import { MineBoardCanvas } from "./MineBoardCanvas";
import { MineBoardGrid } from "./MineBoardGrid";

export interface BoardFocusRequest {
  idx: number;
  nonce: number;
}

export interface MineBoardProps {
  state: MineSweeperState;
  mode: InteractionMode;
  isDark: boolean;
  analysis: SolverAnalysis | null;
  activeHint: SolverHint | null;
  showProbabilities: boolean;
  showDeduced: boolean;
  showReplayAction?: boolean;
  onReveal: (idx: number) => void;
  onFlag: (idx: number) => void;
  onChord: (idx: number) => void;
  onPressingChange?: (pressing: boolean) => void;
  focusRequest?: BoardFocusRequest | null;
}

export function shouldUseCanvas(rows: number, cols: number): boolean {
  return rows * cols > CANVAS_CELL_THRESHOLD;
}

export function MineBoard(props: MineBoardProps) {
  if (shouldUseCanvas(props.state.rows, props.state.cols)) {
    return <MineBoardCanvas {...props} />;
  }
  return <MineBoardGrid key={`${props.state.rows}x${props.state.cols}`} {...props} />;
}
