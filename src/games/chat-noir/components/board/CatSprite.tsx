import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { useT } from "@/i18n/react";
import catPawUrl from "../../assets/cat-paw.svg";
import type { GameStatus } from "../../engine";
import {
  FRAME_MS,
  HOP_SEQUENCE,
  dirOffset,
  frameTravel,
  hopCorrection,
  hopFrames,
  isAwayDir,
  isLeftward,
  phaseAt,
  spriteScale,
  totalFrames,
  type GridPitch,
  type HopDir,
} from "./catAnimation";
import { EYE_RX, EYE_RY, HALO_WIDTH, PUPIL_RX, PUPIL_RY, eyePositions } from "./catDraw";
import { CAT_REST, CAT_TRAPPED, type CatFrame } from "./catFrames";

export interface CatHop {
  /** Changes on every fresh forward move so the hop replays. */
  key: string;
  dir: HopDir;
  fromCx: number;
  fromCy: number;
}

export interface CatSpriteProps {
  /** Center of the cell the cat currently occupies. */
  cx: number;
  cy: number;
  pitch: GridPitch;
  /** Size of shared UI decorations (paw print, speech bubble) relative to a 22px hex. */
  uiScale: number;
  status: GameStatus;
  facingLeft: boolean;
  /** Present only right after a forward move; drives the SWF hop animation. */
  hop: CatHop | null;
  /** Direction of the victory run when the cat escapes. */
  escapeDir: HopDir;
}

type EyeStyle = "open" | "blink" | "sad" | "none";

function CatSilhouette({
  frame,
  scale,
  mirror,
  eyes,
  idle = false,
}: {
  frame: CatFrame;
  scale: number;
  mirror: boolean;
  eyes: EyeStyle;
  idle?: boolean;
}) {
  return (
    <g transform={`scale(${(mirror ? -scale : scale).toFixed(3)}, ${scale.toFixed(3)})`}>
      <g className={idle ? "cn-cat-idle" : undefined}>
        <g className="cn-cat-halo" strokeLinecap="round" strokeLinejoin="round">
          {frame.fill.map((d, i) => (
            <path key={`hf${i}`} d={d} fillRule="evenodd" strokeWidth={HALO_WIDTH} />
          ))}
          {frame.stroke.map((s, i) => (
            <path key={`hs${i}`} d={s.d} fill="none" strokeWidth={s.w + HALO_WIDTH} />
          ))}
        </g>
        <g className="cn-cat-ink" strokeLinecap="round" strokeLinejoin="round">
          {frame.fill.map((d, i) => (
            <path key={`f${i}`} d={d} fillRule="evenodd" stroke="none" />
          ))}
          {frame.stroke.map((s, i) => (
            <path key={`s${i}`} d={s.d} fill="none" strokeWidth={s.w} />
          ))}
        </g>
        {eyes !== "none" &&
          eyePositions(frame).map(([ex, ey], i) =>
            eyes === "sad" ? (
              <path
                key={`e${i}`}
                className="cn-cat-eye"
                d={`M${ex - EYE_RX} ${ey + 0.2}A${EYE_RX} ${EYE_RY * 0.7} 0 0 0 ${ex + EYE_RX} ${ey + 0.2}Z`}
              />
            ) : (
              <g key={`e${i}`} className={eyes === "blink" ? "cn-cat-blink" : undefined}>
                <ellipse className="cn-cat-eye" cx={ex} cy={ey} rx={EYE_RX} ry={EYE_RY} />
                <ellipse className="cn-cat-pupil" cx={ex} cy={ey} rx={PUPIL_RX} ry={PUPIL_RY} />
              </g>
            ),
          )}
      </g>
    </g>
  );
}

/** Ground shadow; shrinks while the cat is airborne. */
function Shadow({ scale, airborne }: { scale: number; airborne: boolean }) {
  const s = airborne ? 0.6 : 1;
  return (
    <ellipse
      className="cn-cat-shadow"
      cx={1.5 * scale}
      cy={8.5 * scale}
      rx={11 * scale * s}
      ry={3 * scale * s}
      opacity={airborne ? 0.12 : 0.22}
    />
  );
}

function translate(x: number, y: number): string {
  return `translate(${x.toFixed(2)}, ${y.toFixed(2)})`;
}

/** Hop frames whose sprite is off the ground (launch through mid-air). */
const AIRBORNE_FRAMES = new Set([2, 3]);

export function CatSprite({
  cx,
  cy,
  pitch,
  uiScale,
  status,
  facingLeft,
  hop: hopProp,
  escapeDir,
}: CatSpriteProps) {
  const t = useT();
  const reduceMotion = useMediaQuery("(prefers-reduced-motion: reduce)");
  const hop = reduceMotion ? null : hopProp;
  const hopKey = hop?.key ?? null;
  const escaping = status === "lose";
  const [anim, setAnim] = useState<{ key: string; frame: number } | null>(null);
  const [prevHopKey, setPrevHopKey] = useState<string | null>(hopKey);
  if (hopKey !== prevHopKey) {
    setPrevHopKey(hopKey);
    if (anim !== null) setAnim(null);
  }

  useEffect(() => {
    if (hopKey === null) return;
    const total = totalFrames(escaping);
    const start = performance.now();
    let id = 0;
    const tick = (now: number) => {
      const frame = Math.max(0, Math.min(total, Math.floor((now - start) / FRAME_MS)));
      setAnim((prev) =>
        prev && prev.key === hopKey && prev.frame === frame ? prev : { key: hopKey, frame },
      );
      if (frame < total) id = window.requestAnimationFrame(tick);
    };
    id = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(id);
  }, [hopKey, escaping]);

  const k = spriteScale(pitch);
  // A brand-new hop starts at frame 0 even before the first animation tick lands.
  const elapsed = hop ? (anim?.key === hop.key ? anim.frame : 0) : null;
  const phase = elapsed === null ? ({ kind: "done" } as const) : phaseAt(elapsed, escaping);

  let cat: ReactNode = null;
  if (hop && phase.kind === "hop") {
    const { frames, mirror } = hopFrames(hop.dir);
    const corr = hopCorrection(hop.dir, phase.frameIdx, pitch);
    const target = dirOffset(hop.dir, pitch);
    const travel = frameTravel(phase.frameIdx);
    cat = (
      <>
        <g transform={translate(hop.fromCx + target.dx * travel, hop.fromCy + target.dy * travel)}>
          <Shadow scale={k} airborne={AIRBORNE_FRAMES.has(phase.frameIdx)} />
        </g>
        <g transform={translate(hop.fromCx + corr.dx, hop.fromCy + corr.dy)}>
          <CatSilhouette
            frame={frames[phase.frameIdx]}
            scale={k}
            mirror={mirror}
            eyes={isAwayDir(hop.dir) ? "none" : "open"}
          />
        </g>
      </>
    );
  } else if (phase.kind === "run") {
    const { frames, mirror } = hopFrames(escapeDir);
    const step = dirOffset(escapeDir, pitch);
    const corr = hopCorrection(escapeDir, phase.frameIdx, pitch);
    cat = (
      <g
        transform={translate(
          cx + step.dx * phase.cycle + corr.dx,
          cy + step.dy * phase.cycle + corr.dy,
        )}
        opacity={phase.opacity.toFixed(3)}
      >
        <CatSilhouette
          frame={frames[phase.frameIdx]}
          scale={k}
          mirror={mirror}
          eyes={isAwayDir(escapeDir) ? "none" : "open"}
        />
      </g>
    );
  } else if (!escaping) {
    const trapped = status === "win";
    cat = (
      <g transform={translate(cx, cy)}>
        <Shadow scale={k} airborne={false} />
        <g className={trapped ? "animate-cat-slump" : undefined}>
          <CatSilhouette
            frame={trapped ? CAT_TRAPPED : CAT_REST}
            scale={k}
            mirror={!facingLeft}
            eyes={trapped ? "sad" : "blink"}
            idle={!trapped}
          />
        </g>
      </g>
    );
  }

  if (!escaping) {
    return (
      <g aria-hidden="true" className="cn-cat pointer-events-none" data-cat-pose={phase.kind}>
        {cat}
      </g>
    );
  }

  // Escaped: the cat dashes off the board (if we saw the hop) and leaves a paw print + "meow~".
  const delayMs = hop ? Math.round(HOP_SEQUENCE.length * FRAME_MS) : 0;
  const delayStyle: CSSProperties = { animationDelay: `${delayMs}ms` };
  const s = uiScale;
  return (
    <g aria-hidden="true" className="cn-cat pointer-events-none" data-cat-pose={phase.kind}>
      <g transform={translate(cx, cy)}>
        <g className="animate-paw-pop" style={delayStyle}>
          <image href={catPawUrl} x={-16 * s} y={-14 * s} width={32 * s} height={28 * s} />
        </g>
      </g>
      {cat}
      <g
        key={`meow-${hopKey ?? "static"}`}
        transform={translate(cx + (isLeftward(escapeDir) ? -6 : 6) * s, cy - 18 * s)}
      >
        <g className="animate-meow-float" style={delayStyle}>
          <rect
            x={-22 * s}
            y={-12 * s}
            width={44 * s}
            height={16 * s}
            rx={8 * s}
            fill="#fffbeb"
            stroke="#f59e0b"
            strokeWidth={1.2}
          />
          <text
            x={0}
            y={-3.5 * s}
            textAnchor="middle"
            dominantBaseline="central"
            fontSize={9.5 * s}
            fontWeight="700"
            fill="#b45309"
          >
            {t("game.chatNoir.board.meow")}
          </text>
        </g>
      </g>
    </g>
  );
}
