import type { CatFrame, CatHeadKind } from "./catFrames";

/**
 * Eye anchors in head-symbol coordinates. The SWF cat is a pure silhouette; small amber eyes
 * pinned to the head symbol give it expression without redrawing any of the original art.
 */
export const EYE_ANCHORS: Record<CatHeadKind, readonly (readonly [number, number])[]> = {
  front: [
    [-7, -28.6],
    [-2.2, -28.4],
  ],
  side: [[-9.4, -31]],
};

export const EYE_RX = 1.35;
export const EYE_RY = 1.7;
export const PUPIL_RX = 0.45;
export const PUPIL_RY = 1.3;
/** Extra stroke (SWF px) for the contrast halo drawn behind the silhouette. */
export const HALO_WIDTH = 2.2;

export interface CatPalette {
  ink: string;
  halo: string;
  eye: string;
}

export const CAT_PALETTE_LIGHT: CatPalette = {
  ink: "#111827",
  halo: "rgba(255, 255, 255, 0.6)",
  eye: "#facc15",
};

export const CAT_PALETTE_DARK: CatPalette = {
  ink: "#05070c",
  halo: "rgba(226, 232, 240, 0.5)",
  eye: "#fde047",
};

export function eyePositions(frame: CatFrame): [number, number][] {
  return EYE_ANCHORS[frame.head.kind].map(([x, y]) => [x + frame.head.dx, y + frame.head.dy]);
}

const pathCache = new Map<string, Path2D>();

function cachedPath(d: string): Path2D {
  let p = pathCache.get(d);
  if (!p) {
    p = new Path2D(d);
    pathCache.set(d, p);
  }
  return p;
}

/**
 * Canvas twin of the SVG `CatSilhouette` for the large-board renderer (static poses only).
 * `scale` maps SWF pixels to board pixels; `mirror` faces the cat right.
 */
export function drawCatFrame(
  ctx: CanvasRenderingContext2D,
  frame: CatFrame,
  x: number,
  y: number,
  scale: number,
  mirror: boolean,
  palette: CatPalette,
  eyes: "open" | "sad",
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(mirror ? -scale : scale, scale);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  for (const pass of ["halo", "ink"] as const) {
    const color = pass === "halo" ? palette.halo : palette.ink;
    const extra = pass === "halo" ? HALO_WIDTH : 0;
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    for (const d of frame.fill) {
      const p = cachedPath(d);
      ctx.fill(p, "evenodd");
      if (extra > 0) {
        ctx.lineWidth = extra;
        ctx.stroke(p);
      }
    }
    for (const s of frame.stroke) {
      ctx.lineWidth = s.w + extra;
      ctx.stroke(cachedPath(s.d));
    }
  }

  for (const [ex, ey] of eyePositions(frame)) {
    ctx.fillStyle = palette.eye;
    ctx.beginPath();
    if (eyes === "sad") {
      ctx.ellipse(ex, ey + 0.2, EYE_RX, EYE_RY * 0.7, 0, 0, Math.PI);
    } else {
      ctx.ellipse(ex, ey, EYE_RX, EYE_RY, 0, 0, Math.PI * 2);
    }
    ctx.fill();
    if (eyes === "open") {
      ctx.fillStyle = palette.ink;
      ctx.beginPath();
      ctx.ellipse(ex, ey, PUPIL_RX, PUPIL_RY, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}
