import catPawUrl from "../../assets/cat-paw.svg";
import { hexToPixel, type GameStatus, type HexCoord } from "../../engine";
import { resolveCatFacing, type CatHistoryStep } from "./catAnimation";
import { CAT_PALETTE_DARK, CAT_PALETTE_LIGHT, drawCatFrame } from "./catDraw";
import { CAT_REST, CAT_TRAPPED } from "./catFrames";

export function loadCatPawSprite(onLoad: () => void): HTMLImageElement | null {
  if (typeof Image === "undefined") return null;
  const img = new Image();
  img.onload = onLoad;
  img.src = catPawUrl;
  return img;
}

export interface CanvasCatDrawOptions {
  readonly cat: HexCoord;
  readonly status: GameStatus;
  readonly isDark: boolean;
  readonly history: readonly CatHistoryStep[];
  readonly cursor: number;
  /** 0..1 fade-in alpha for the cat/cat-paw on a newly revealed board. */
  readonly revealAlpha: number;
  readonly paw: HTMLImageElement | null;
  readonly hexRadius: number;
  readonly hexGap: number;
  readonly catScale: number;
}

/** Draws the static cat pose (or escaped paw print) for the Canvas board renderer. */
export function drawCanvasCat(ctx: CanvasRenderingContext2D, options: CanvasCatDrawOptions): void {
  const { cat, status, isDark, history, cursor, revealAlpha, paw, hexRadius, hexGap, catScale } =
    options;
  if (revealAlpha <= 0.01) return;

  const { cx: catCx, cy: catCy } = hexToPixel(cat.x, cat.y, hexRadius, hexGap);
  if (status === "lose") {
    if (paw && paw.complete && paw.naturalWidth > 0) {
      const s = (hexRadius / 22) * 1.15;
      ctx.save();
      ctx.globalAlpha = revealAlpha;
      ctx.drawImage(paw, catCx - 16 * s, catCy - 14 * s, 32 * s, 28 * s);
      ctx.restore();
    }
    return;
  }

  const { facingLeft } = resolveCatFacing(history, cursor, hexRadius, hexGap);
  ctx.save();
  ctx.fillStyle = isDark ? "#020617" : "#0f172a";
  ctx.globalAlpha = 0.22 * revealAlpha;
  ctx.beginPath();
  ctx.ellipse(
    catCx + 1.5 * catScale,
    catCy + 8.5 * catScale,
    11 * catScale,
    3 * catScale,
    0,
    0,
    Math.PI * 2,
  );
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.globalAlpha = revealAlpha;
  drawCatFrame(
    ctx,
    status === "win" ? CAT_TRAPPED : CAT_REST,
    catCx,
    catCy,
    catScale,
    !facingLeft,
    isDark ? CAT_PALETTE_DARK : CAT_PALETTE_LIGHT,
    status === "win" ? "sad" : "open",
  );
  ctx.restore();
}
