---
name: parse-flash
description: >-
  Parse, inspect, and extract assets or game logic from Adobe Flash (.swf)
  files without external SWF tools. Use when reverse-engineering .swf binaries,
  inspecting SWF tags, timelines, or ActionScript, or extracting vector shapes
  and frame animations into SVG or Canvas.
---

# Parse Flash (`.swf`)

## 1. Inspect Container, Tags & Timelines

Run the bundled zero-dependency inspector on the target `.swf` file:

```bash
python3 .agents/skills/parse-flash/scripts/swf_inspect.py <file.swf>
```

- Inflates `FWS` (raw), `CWS` (zlib), and `ZWS` (LZMA) containers and prints SWF version, stage dimensions (px), FPS, frame count, exported symbols (`ExportAssets` / `SymbolClass`), `FrameLabel`s, and the full tag tree including nested `DefineSprite` timelines.
- Replay a sprite's per-frame display list (`PlaceObject2`/`PlaceObject3`/`RemoveObject2`), matrices, and action string previews (`--sprite 0` replays the main timeline):

```bash
python3 .agents/skills/parse-flash/scripts/swf_inspect.py <file.swf> --sprite <spriteId>
```

## 2. Inspect ActionScript Logic

- **AVM1 (`DoAction`, SWF ≤ 9)**: Disassemble bytecode on a sprite frame (`--avm1 0 <frame>` for the main timeline; `<frame>` is a 0-based index matching `f00`, `f01`, ... in `--sprite` output) to recover state machines, frame labels, grid pitches, and movement deltas:

```bash
python3 .agents/skills/parse-flash/scripts/swf_inspect.py <file.swf> --avm1 <spriteId> <frame>
```

- **AVM2 (`DoABC`, AS3)**: Locate `DoABC` (`82`) tags and `SymbolClass` (`76`) mappings in the tag dump to identify class/method names and string constants.

## 3. Extract Vector Shapes & Sprite Animations (Sub-Workflow)

When you need to export `DefineShape1-4` vector artwork or `DefineSprite` animations into SVG or Canvas frame modules, read [references/vector-extract.md](./references/vector-extract.md).

## 4. Other Embedded Media Tags

- **Bitmaps**: `DefineBits` (`6`) + `JPEGTables` (`8`), `DefineBitsJPEG2` (`21`), `DefineBitsJPEG3` (`35`, with zlib alpha), `DefineBitsLossless` (`20`), `DefineBitsLossless2` (`36`, zlib ARGB).
- **Audio**: `DefineSound` (`14`, MP3/ADPCM/raw) and `StartSound` (`15`).

## 5. Verification

Before wiring extracted animations into an app:

- Keep extracted vector frame modules SSR-safe: export pure SVG path strings and instantiate/cache `Path2D` lazily inside browser-only code when rendering on Canvas.
- Render all extracted frames onto a Playwright HTML contact sheet with origin markers to verify bounding boxes, alignment, and anchor coordinates visually.
- When calibrating extracted SWF hop/travel animations to a target grid pitch, measure each directional sprite's actual final-frame displacement from the extracted frames rather than assuming it equals the nominal SWF grid pitch (asymmetric sprites otherwise overshoot and snap back onto the rest pose).
