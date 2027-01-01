import type {
  CatThoughtTrace,
  ChatNoirConfig,
  ChatNoirState,
  EscapeField,
  ForgeTool,
  WhatIfPreview,
} from "../../engine";
import type { MindPhase } from "../panels/CatMindPanel";
import { HexBoardCanvas } from "./HexBoardCanvas";
import { HexBoardSvg } from "./HexBoardSvg";

export interface ChatNoirFocusRequest {
  idx: number;
  nonce: number;
}

export interface HexBoardProps {
  state: ChatNoirState;
  config: ChatNoirConfig;
  useCanvas: boolean;
  isDark: boolean;
  field: EscapeField;
  dagCells: Set<number>;
  whatIfPreview: WhatIfPreview | null;
  thoughtTrace: CatThoughtTrace | null;
  mindPhase: MindPhase;
  hintCellIdx: number | null;
  onCellClick: (x: number, y: number) => void;
  onCellHover?: (x: number, y: number) => void;
  onCellLeave?: () => void;
  focusRequest?: ChatNoirFocusRequest | null;
  catRevealKey?: number;
  hideCat?: boolean;
  /** Changes force-remount SVG cells so color changes skip the CSS fill transition. */
  wallsSnapKey?: number;
  forgeTool?: ForgeTool;
  isAutoTrapping?: boolean;
}

/**
 * Unified hex board facade choosing between interactive SVG (with overlays/a11y)
 * and frustum-culled high-DPI Canvas (for large grids).
 */
export function HexBoard({
  state,
  config,
  useCanvas,
  isDark,
  field,
  dagCells,
  whatIfPreview,
  thoughtTrace,
  mindPhase,
  hintCellIdx,
  onCellClick,
  onCellHover,
  onCellLeave,
  focusRequest,
  catRevealKey = 0,
  hideCat = false,
  wallsSnapKey = 1,
  forgeTool = "wall",
  isAutoTrapping = false,
}: HexBoardProps) {
  if (useCanvas) {
    return (
      <HexBoardCanvas
        state={state}
        isDark={isDark}
        field={field}
        dagCells={dagCells}
        hintCellIdx={hintCellIdx}
        showHeatmap={config.showHeatmap}
        showPaths={config.showPaths}
        onCellClick={onCellClick}
        catRevealKey={catRevealKey}
        hideCat={hideCat}
        forgeTool={forgeTool}
        isAutoTrapping={isAutoTrapping}
      />
    );
  }

  return (
    <HexBoardSvg
      state={state}
      isDark={isDark}
      field={field}
      dagCells={dagCells}
      whatIfPreview={whatIfPreview}
      thoughtTrace={thoughtTrace}
      mindPhase={mindPhase}
      hintCellIdx={hintCellIdx}
      showHeatmap={config.showHeatmap}
      showPaths={config.showPaths}
      showCoords={config.showCoords}
      onCellClick={onCellClick}
      onCellHover={onCellHover}
      onCellLeave={onCellLeave}
      focusRequest={focusRequest}
      catRevealKey={catRevealKey}
      hideCat={hideCat}
      wallsSnapKey={wallsSnapKey}
      forgeTool={forgeTool}
      isAutoTrapping={isAutoTrapping}
    />
  );
}
