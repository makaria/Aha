import type { MutableRefObject } from "react";
import type {
  CatThoughtTrace,
  ChatNoirConfig,
  ChatNoirState,
  EscapeField,
  WhatIfPreview,
} from "../../engine";
import type { MindPhase } from "../panels/CatMindPanel";
import { HexBoardCanvas } from "./HexBoardCanvas";
import { HexBoardSvg } from "./HexBoardSvg";

export interface ChatNoirFocusRequest {
  idx: number;
  nonce: number;
}

/** Returns the client-space center of a hex cell from the active board renderer. */
export type CellCenterResolver = (x: number, y: number) => { x: number; y: number } | null;
export type CellCenterRef = MutableRefObject<CellCenterResolver | null>;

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
  cellCenterRef?: CellCenterRef;
  /** Changes force-remount SVG cells so color changes skip the CSS fill transition. */
  wallsSnapKey?: number;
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
  cellCenterRef,
  wallsSnapKey = 1,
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
        cellCenterRef={cellCenterRef}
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
      cellCenterRef={cellCenterRef}
      wallsSnapKey={wallsSnapKey}
    />
  );
}
