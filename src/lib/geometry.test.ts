import { describe, expect, it } from "vite-plus/test";
import { angleAt, distance, distanceSquared, fermatPoint } from "./geometry";

describe("geometry", () => {
  it("computes distance and squared distance", () => {
    expect(distanceSquared({ x: 0, y: 0 }, { x: 3, y: 4 })).toBe(25);
    expect(distance({ x: 0, y: 0 }, { x: 3, y: 4 })).toBe(5);
  });

  it("computes interior angle", () => {
    const rightAngle = angleAt({ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 1 });
    expect(rightAngle).toBeCloseTo(Math.PI / 2, 6);
  });

  it("computes the Fermat point of an equilateral triangle at its centroid", () => {
    const a = { x: 0, y: 0 };
    const b = { x: 100, y: 0 };
    const c = { x: 50, y: 50 * Math.sqrt(3) };
    const f = fermatPoint(a, b, c);
    expect(f).not.toBeNull();
    expect(f!.x).toBeCloseTo(50, 5);
    expect(f!.y).toBeCloseTo((50 * Math.sqrt(3)) / 3, 5);
  });

  it("produces 120-degree angles at the Fermat point of a right triangle", () => {
    const a = { x: 0, y: 0 };
    const b = { x: 0, y: 100 };
    const c = { x: 100, y: 0 };
    const f = fermatPoint(a, b, c)!;
    expect(angleAt(f, a, b)).toBeCloseTo((Math.PI * 2) / 3, 5);
    expect(angleAt(f, b, c)).toBeCloseTo((Math.PI * 2) / 3, 5);
    expect(angleAt(f, c, a)).toBeCloseTo((Math.PI * 2) / 3, 5);
  });

  it("returns the obtuse vertex when an angle is >= 120 degrees", () => {
    const a = { x: 0, y: 0 };
    const b = { x: -100, y: 10 };
    const c = { x: 100, y: 10 };
    const f = fermatPoint(a, b, c);
    expect(f).toEqual(a);
  });

  it("returns null for collinear points", () => {
    expect(fermatPoint({ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 2 })).toBeNull();
  });
});
