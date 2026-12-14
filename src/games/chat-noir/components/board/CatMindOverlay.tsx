import { useMemo } from "react";
import {
  fromIndex,
  hexToPixel,
  type CandidateEval,
  type CatThoughtTrace,
  type Difficulty,
} from "../../engine";
import type { MindPhase } from "../panels/CatMindPanel";

export interface CatMindOverlayProps {
  trace: CatThoughtTrace;
  phase: MindPhase;
  catIdx: number;
  catPx: { cx: number; cy: number };
  cols: number;
  radius: number;
  gap: number;
  outerPoints: string;
  isDark?: boolean;
}

function formatCandidateBadge(cand: CandidateEval, difficulty: Difficulty): string {
  if (difficulty === "normal") {
    return `d${cand.dist}·${cand.routes}r`;
  }
  if (difficulty === "hard" && cand.postBlockDist !== undefined) {
    const post = Number.isFinite(cand.postBlockDist) ? String(cand.postBlockDist) : "∞";
    return `d${cand.dist}→${post}`;
  }
  return `d${cand.dist}`;
}

function getCandidateColors(chosen: boolean, isDark: boolean) {
  if (chosen) {
    return isDark
      ? { fill: "#431407", stroke: "#ea580c", text: "#fdba74" }
      : { fill: "#ffedd5", stroke: "#ea580c", text: "#c2410c" };
  }
  return isDark
    ? { fill: "#1e293b", stroke: "#94a3b8", text: "#e2e8f0" }
    : { fill: "#f1f5f9", stroke: "#64748b", text: "#334155" };
}

/**
 * Calm, single-concept-at-a-time algorithm overlay driven by the user's selected phase:
 *   Phase 1: Static reverse-BFS distance rings (border -> Neko).
 *   Phase 2: Candidate neighbor scores + Hard AI's anticipated counter-block (red X).
 *   Phase 3: Chosen move + clean predicted escape path (1 -> 2 -> ... -> Exit).
 */
export function CatMindOverlay({
  trace,
  phase,
  catIdx,
  catPx,
  cols,
  radius,
  gap,
  outerPoints,
  isDark = false,
}: CatMindOverlayProps) {
  const polylinePoints = useMemo(() => {
    if (phase !== 3 || trace.primaryPath.length === 0) return "";
    const pts = [`${catPx.cx.toFixed(1)},${catPx.cy.toFixed(1)}`];
    for (const idx of trace.primaryPath) {
      const c = fromIndex(idx, cols);
      const p = hexToPixel(c.x, c.y, radius, gap);
      pts.push(`${p.cx.toFixed(1)},${p.cy.toFixed(1)}`);
    }
    return pts.join(" ");
  }, [phase, trace.primaryPath, catPx, cols, radius, gap]);

  if (phase === 1) {
    const maxLayer = Math.max(1, trace.bfsLayers.length - 1);
    return (
      <g className="pointer-events-none">
        {trace.bfsLayers.map((layer, layerIdx) => {
          const opacity = 0.28 - (layerIdx / maxLayer) * 0.16;
          return layer.map((idx) => {
            if (idx === catIdx) return null;
            const coord = fromIndex(idx, cols);
            const { cx, cy } = hexToPixel(coord.x, coord.y, radius, gap);
            return (
              <g key={`bfs-${idx}`} transform={`translate(${cx.toFixed(2)}, ${cy.toFixed(2)})`}>
                <polygon
                  points={outerPoints}
                  fill={isDark ? "#38bdf8" : "#0ea5e9"}
                  fillOpacity={isDark ? opacity * 1.15 : opacity}
                />
                <text
                  textAnchor="middle"
                  dominantBaseline="central"
                  fontSize={radius * 0.44}
                  fontWeight="700"
                  fill={isDark ? "#f0f9ff" : "#0369a1"}
                  stroke={isDark ? "#0f172a" : "none"}
                  strokeWidth={isDark ? 2.5 : 0}
                  paintOrder="stroke"
                  className="font-mono"
                >
                  {layerIdx}
                </text>
              </g>
            );
          });
        })}
      </g>
    );
  }

  if (phase === 2) {
    const chosen = trace.candidates.find((c) => c.chosen);
    const counterPx = chosen?.worstCounterBlockCoord
      ? hexToPixel(chosen.worstCounterBlockCoord.x, chosen.worstCounterBlockCoord.y, radius, gap)
      : null;

    return (
      <g className="pointer-events-none">
        {trace.candidates.map((cand) => {
          const { cx, cy } = hexToPixel(cand.coord.x, cand.coord.y, radius, gap);
          const label = formatCandidateBadge(cand, trace.difficulty);
          const colors = getCandidateColors(cand.chosen, isDark);
          return (
            <g
              key={`cand-${cand.cellIdx}`}
              transform={`translate(${cx.toFixed(2)}, ${cy.toFixed(2)})`}
            >
              <polygon
                points={outerPoints}
                fill={colors.fill}
                fillOpacity={0.85}
                stroke={colors.stroke}
                strokeWidth={cand.chosen ? 2.4 : 1.4}
              />
              <text
                textAnchor="middle"
                dominantBaseline="central"
                fontSize={radius * 0.38}
                fontWeight="700"
                fill={colors.text}
                className="font-mono"
              >
                {label}
              </text>
            </g>
          );
        })}

        {counterPx && (
          <g transform={`translate(${counterPx.cx.toFixed(2)}, ${counterPx.cy.toFixed(2)})`}>
            <polygon
              points={outerPoints}
              fill="#fee2e2"
              fillOpacity={0.6}
              stroke="#dc2626"
              strokeWidth={2}
              strokeDasharray="4 2"
            />
            <path
              d={`M ${-radius * 0.28} ${-radius * 0.28} L ${radius * 0.28} ${radius * 0.28} M ${radius * 0.28} ${-radius * 0.28} L ${-radius * 0.28} ${radius * 0.28}`}
              stroke="#dc2626"
              strokeWidth={2.4}
              strokeLinecap="round"
            />
          </g>
        )}
      </g>
    );
  }

  // Phase 3: Clean final decision & escape trajectory
  if (trace.primaryPath.length === 0) return null;

  return (
    <g className="pointer-events-none">
      <polyline
        points={polylinePoints}
        fill="none"
        stroke="#ea580c"
        strokeWidth={2.2}
        strokeDasharray="4 3"
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity={0.85}
      />
      {trace.primaryPath.map((idx, stepIdx) => {
        const coord = fromIndex(idx, cols);
        const { cx, cy } = hexToPixel(coord.x, coord.y, radius, gap);
        const isExit = stepIdx === trace.primaryPath.length - 1;
        return (
          <g key={idx} transform={`translate(${cx.toFixed(2)}, ${cy.toFixed(2)})`}>
            <circle
              cx={0}
              cy={0}
              r={radius * 0.38}
              fill={isExit ? "#dc2626" : "#ea580c"}
              stroke="#ffffff"
              strokeWidth={1.5}
            />
            <text
              textAnchor="middle"
              dominantBaseline="central"
              fontSize={radius * 0.4}
              fontWeight="700"
              fill="#ffffff"
              className="font-mono"
            >
              {stepIdx + 1}
            </text>
          </g>
        );
      })}
    </g>
  );
}
