export interface Point {
  x: number;
  y: number;
}

const SQRT3 = Math.sqrt(3);
const TWO_PI_OVER_3 = (Math.PI * 2) / 3;
const EPSILON = 1e-9;

export function distanceSquared(a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  return dx * dx + dy * dy;
}

export function distance(a: Point, b: Point): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

/**
 * Interior angle at vertex `vertex` formed by rays `vertex -> a` and `vertex -> b`, in [0, PI].
 */
export function angleAt(vertex: Point, a: Point, b: Point): number {
  const ux = a.x - vertex.x;
  const uy = a.y - vertex.y;
  const vx = b.x - vertex.x;
  const vy = b.y - vertex.y;
  const mag = Math.hypot(ux, uy) * Math.hypot(vx, vy);
  if (mag < EPSILON) return 0;
  const cos = Math.max(-1, Math.min(1, (ux * vx + uy * vy) / mag));
  return Math.acos(cos);
}

/**
 * Computes the Torricelli–Fermat point of triangle (a, b, c).
 * - If any interior angle is >= 120°, that vertex itself minimizes total distance.
 * - Returns `null` if the points are collinear or coincident.
 */
export function fermatPoint(a: Point, b: Point, c: Point): Point | null {
  const cross = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  if (Math.abs(cross) < EPSILON) return null;

  if (angleAt(a, b, c) >= TWO_PI_OVER_3 - EPSILON) return { ...a };
  if (angleAt(b, a, c) >= TWO_PI_OVER_3 - EPSILON) return { ...b };
  if (angleAt(c, a, b) >= TWO_PI_OVER_3 - EPSILON) return { ...c };

  // Build outward equilateral triangle apexes on sides AC (away from B) and AB (away from C)
  const apex = (p1: Point, p2: Point, opposite: Point): Point => {
    const mx = (p1.x + p2.x) * 0.5;
    const my = (p1.y + p2.y) * 0.5;
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    // Two candidate normals
    let nx = -dy;
    let ny = dx;
    // Ensure normal points away from `opposite`
    const dot = nx * (opposite.x - mx) + ny * (opposite.y - my);
    if (dot > 0) {
      nx = -nx;
      ny = -ny;
    }
    return {
      x: mx + SQRT3 * 0.5 * nx,
      y: my + SQRT3 * 0.5 * ny,
    };
  };

  const e = apex(a, c, b);
  const f = apex(a, b, c);

  // Intersect lines BE and CF
  const a1 = e.y - b.y;
  const b1 = b.x - e.x;
  const c1 = a1 * b.x + b1 * b.y;

  const a2 = f.y - c.y;
  const b2 = c.x - f.x;
  const c2 = a2 * c.x + b2 * c.y;

  const det = a1 * b2 - a2 * b1;
  if (Math.abs(det) < EPSILON) return null;

  return {
    x: (c1 * b2 - c2 * b1) / det,
    y: (a1 * c2 - a2 * c1) / det,
  };
}
