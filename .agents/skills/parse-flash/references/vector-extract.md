# Extracting Vector Shapes & Sprite Animations from SWF

Use this sub-workflow after running `scripts/swf_inspect.py` when porting Flash vector characters or frame-by-frame animations into SVG or Canvas. For a complete working example in this repository, see [scripts/extract-chat-noir-cat.py](../../../../scripts/extract-chat-noir-cat.py).

## 1. Coordinate & Matrix Conventions

- **Twips**: SWF coordinates and stroke widths are in twips (`1 px = 20 twips`). Divide all shape coordinates, line widths, and `MATRIX` translations `(tx, ty)` by `20.0`.
- **MATRIX**: `scaleX` (`a`), `scaleY` (`d`), `rotateSkew0` (`b`), `rotateSkew1` (`c`) are 16.16 fixed-point values; `tx`, `ty` are signed bitfields in twips.

## 2. Decoding `DefineShape1–4` (`2`, `22`, `32`, `83`)

1. Read `shapeId` (`u16`), `bounds` (`RECT`), and for `DefineShape4` (`83`) also `edgeBounds` (`RECT`) and flags (`u8`).
2. Read `FILLSTYLEARRAY` (solid RGB/RGBA, linear/radial/focal gradients, bitmap fills) and `LINESTYLEARRAY` (in `DefineShape4`, parse cap/join/hasFill flags before color/width).
3. Read `SHAPEWITHSTYLE` records bit-by-bit:
   - `StyleChangeRecord`: track current `(x, y)` pen, `fillStyle0`, `fillStyle1`, `lineStyle`, and `NewStyles` resets.
   - `StraightEdgeRecord` & `CurvedEdgeRecord` (quadratic Bézier `Q cx cy ax ay`).
4. **Chaining paths**:
   - In SWF, `fillStyle1` is to the right of the directed edge, and `fillStyle0` is to the left. Append `(x0, y0 -> x1, y1)` for `fillStyle1`, and **reverse** `(x1, y1 -> x0, y0)` for `fillStyle0` so all fill contours share a consistent winding direction.
   - Chain segments where `end == next_start` into closed subpaths (`Z`) and render with `fill-rule="evenodd"`.
   - Keep `lineStyle` paths unclosed with `stroke-linecap="round"` and `stroke-linejoin="round"` (matching Flash defaults).

## 3. Replaying `DefineSprite` Timelines (`39`)

- Simulate `PlaceObject2` (`26`) / `PlaceObject3` (`70`) and `RemoveObject2` (`28`) / `RemoveObject` (`5`) in frame order on a `depth -> displayObject` map.
- When `move` (`flags & 1`) is set without `id` (`flags & 2`), inherit the existing character ID at that `depth` and update only `matrix` / `cxform`.
- **Symmetry & Sub-symbols**: Check parent sprites (e.g. `mcCat`) for `scaleX ≈ -1` (`[-1, 0, 0, 1]`) — Flash movies typically draw only one side (e.g. `W`, `SW`, `NW`) and mirror horizontally for `E`, `SE`, `NE`.
- **Dynamic Anchors**: If a sprite places a reusable head/limb shape ID across frames, record its `(dx, dy)` translation per frame so the renderer can anchor procedural details (eyes, blinks, highlights) dynamically.

## 4. Aligning Timing & Grid Pitch

- Inspect the SWF header FPS (`24 fps` in classic Flash) and AVM1 `DoAction` constants for the original grid pitch (e.g., `34×26` px).
- Scale the extracted SWF sprite uniformly so its column pitch matches the target board's column pitch, and spread any row-pitch difference linearly across the hop's travel curve (`hopCorrection`) so the character lands on the exact target cell center.

## 5. Contact-Sheet Verification & SSR-Safe Sharing

- Keep extracted frame modules SSR-safe when sharing geometry between SVG and Canvas: store paths as plain SVG path data strings and lazily instantiate/cache `Path2D` objects inside browser-only code so SSR prerendering never touches `Path2D`.
- Render every extracted pose/frame into an HTML grid with a red `(0, 0)` origin dot and screenshot it with headless Playwright to verify there are no missing fills, unclosed contours, inverted windings, or misaligned anchor points before integrating into the app.
