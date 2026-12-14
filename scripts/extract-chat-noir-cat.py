#!/usr/bin/env python3
"""Extract the black-cat animation from the original Chat Noir Flash movie.

Usage:
  python3 scripts/extract-chat-noir-cat.py path/to/chatnoir.swf \
      src/games/chat-noir/components/board/catFrames.ts

Dependency-free SWF reader: inflates the CWS container, walks the tag stream,
decodes DefineShape1-4 edge records into SVG path data, and replays the cat
sprites' PlaceObject2/RemoveObject2 timelines.

Sprite map in the original movie (mcCat = sprite 32):
  18 -> hop south-west (frame 0 = resting pose, frame 1 = crouch / "caught" pose)
  25 -> hop west (also the escape run)
  31 -> hop north-west
Mirroring these horizontally yields E / SE / NE. Shapes 13 and 20 are the
front and profile heads, recorded so the game can anchor eyes to them.
"""

import struct
import sys
import zlib
from collections import defaultdict


# ---------------------------------------------------------------- container


def load_swf(path):
    data = open(path, "rb").read()
    if data[:3] == b"CWS":
        data = data[:8] + zlib.decompress(data[8:])
    elif data[:3] != b"FWS":
        raise SystemExit("unsupported SWF signature %r" % data[:3])
    return data


def header_end(data):
    nbits = data[8] >> 3
    return 8 + (5 + 4 * nbits + 7) // 8 + 4


def iter_tags(data, pos, end):
    while pos < end:
        head = struct.unpack_from("<H", data, pos)[0]
        pos += 2
        code, length = head >> 6, head & 0x3F
        if length == 0x3F:
            length = struct.unpack_from("<I", data, pos)[0]
            pos += 4
        yield code, pos, length
        pos += length
        if code == 0:
            break


class Bits:
    def __init__(self, data, pos):
        self.d, self.pos, self.bit = data, pos, 0

    def ub(self, n):
        v = 0
        for _ in range(n):
            v = (v << 1) | ((self.d[self.pos] >> (7 - self.bit)) & 1)
            self.bit += 1
            if self.bit == 8:
                self.bit, self.pos = 0, self.pos + 1
        return v

    def sb(self, n):
        if n == 0:
            return 0
        v = self.ub(n)
        return v - (1 << n) if v & (1 << (n - 1)) else v

    def fb(self, n):
        return self.sb(n) / 65536.0

    def align(self):
        if self.bit:
            self.bit, self.pos = 0, self.pos + 1

    def u8(self):
        self.align()
        self.pos += 1
        return self.d[self.pos - 1]

    def u16(self):
        self.align()
        self.pos += 2
        return struct.unpack_from("<H", self.d, self.pos - 2)[0]

    def rect(self):
        self.align()
        n = self.ub(5)
        r = [self.sb(n) for _ in range(4)]
        self.align()
        return r

    def matrix(self):
        self.align()
        a = d = 1.0
        b = c = 0.0
        if self.ub(1):
            n = self.ub(5)
            a, d = self.fb(n), self.fb(n)
        if self.ub(1):
            n = self.ub(5)
            b, c = self.fb(n), self.fb(n)
        n = self.ub(5)
        tx, ty = self.sb(n), self.sb(n)
        self.align()
        return [a, b, c, d, tx, ty]

    def cxform(self):
        self.align()
        has_add, has_mul, n = self.ub(1), self.ub(1), self.ub(4)
        if has_mul:
            [self.sb(n) for _ in range(4)]
        if has_add:
            [self.sb(n) for _ in range(4)]
        self.align()


# ------------------------------------------------------------------ shapes


def read_rgb(b, alpha):
    c = (b.u8(), b.u8(), b.u8())
    return c + ((b.u8(),) if alpha else (255,))


def read_gradient(b, alpha, focal):
    b.align()
    b.ub(4)
    n = b.ub(4)
    stops = [(b.u8(), read_rgb(b, alpha)) for _ in range(n)]
    if focal:
        b.pos += 2
    return stops


def read_fill(b, ver):
    kind = b.u8()
    if kind == 0:
        return {"t": "solid", "c": read_rgb(b, ver >= 3)}
    if kind in (0x10, 0x12, 0x13):
        b.matrix()
        return {"t": "gradient", "stops": read_gradient(b, ver >= 3, kind == 0x13)}
    if kind in (0x40, 0x41, 0x42, 0x43):
        b.u16()
        b.matrix()
        return {"t": "bitmap"}
    raise ValueError("unknown fill type %#x" % kind)


def read_fills(b, ver):
    n = b.u8()
    if n == 0xFF and ver >= 2:
        n = b.u16()
    return [read_fill(b, ver) for _ in range(n)]


def read_lines(b, ver):
    n = b.u8()
    if n == 0xFF:
        n = b.u16()
    lines = []
    for _ in range(n):
        width = b.u16()
        if ver == 4:
            b.align()
            b.ub(2)  # start cap
            join = b.ub(2)
            has_fill = b.ub(1)
            b.ub(3)
            b.ub(5)
            b.ub(1)
            b.ub(2)  # end cap
            if join == 2:
                b.u16()
            if has_fill:
                read_fill(b, ver)
            else:
                read_rgb(b, True)
        else:
            read_rgb(b, ver >= 3)
        lines.append({"w": width})
    return lines


def parse_shape(data, pos, ver):
    b = Bits(data, pos)
    sid = b.u16()
    b.rect()
    if ver == 4:
        b.rect()
        b.u8()
    fills, lines = read_fills(b, ver), read_lines(b, ver)
    b.align()
    nf, nl = b.ub(4), b.ub(4)
    x = y = f0 = f1 = ln = 0
    groups, edges = [], []
    while True:
        if b.ub(1) == 0:
            flags = b.ub(5)
            if flags == 0:
                break
            if flags & 1:
                n = b.ub(5)
                x, y = b.sb(n), b.sb(n)
            if flags & 2:
                f0 = b.ub(nf)
            if flags & 4:
                f1 = b.ub(nf)
            if flags & 8:
                ln = b.ub(nl)
            if flags & 16:
                groups.append((fills, lines, edges))
                edges = []
                fills, lines = read_fills(b, ver), read_lines(b, ver)
                b.align()
                nf, nl = b.ub(4), b.ub(4)
                f0 = f1 = ln = 0
        elif b.ub(1):  # straight edge
            n = b.ub(4) + 2
            if b.ub(1):
                dx, dy = b.sb(n), b.sb(n)
            elif b.ub(1):
                dx, dy = 0, b.sb(n)
            else:
                dx, dy = b.sb(n), 0
            edges.append((f0, f1, ln, x, y, None, None, x + dx, y + dy))
            x, y = x + dx, y + dy
        else:  # quadratic curve
            n = b.ub(4) + 2
            cx, cy = x + b.sb(n), y + b.sb(n)
            ax, ay = cx + b.sb(n), cy + b.sb(n)
            edges.append((f0, f1, ln, x, y, cx, cy, ax, ay))
            x, y = ax, ay
    groups.append((fills, lines, edges))
    return sid, groups


# ---------------------------------------------------------------- timelines


def parse_place2(data, pos):
    b = Bits(data, pos)
    flags = b.u8()
    rec = {"depth": b.u16(), "move": bool(flags & 1)}
    if flags & 2:
        rec["id"] = b.u16()
    if flags & 4:
        rec["m"] = b.matrix()
    if flags & 8:
        b.cxform()
    return rec


def parse_timeline(data, start, end):
    frames, ops = [], []
    for code, pos, _ in iter_tags(data, start, end):
        if code == 26:
            ops.append(("place", parse_place2(data, pos)))
        elif code == 28:
            ops.append(("remove", struct.unpack_from("<H", data, pos)[0]))
        elif code == 1:
            frames.append(ops)
            ops = []
    return frames


def display_lists(frames):
    dl, out = {}, []
    for ops in frames:
        for op, arg in ops:
            if op == "remove":
                dl.pop(arg, None)
                continue
            obj = dict(dl.get(arg["depth"], {})) if arg["move"] else {}
            obj.update({k: arg[k] for k in ("id", "m") if k in arg})
            dl[arg["depth"]] = obj
        out.append({k: dict(v) for k, v in dl.items()})
    return out


# ---------------------------------------------------------------- emitting


def num(v):
    s = ("%.2f" % v).rstrip("0").rstrip(".")
    return "0" if s == "-0" else s


def chain(segs):
    by_start = defaultdict(list)
    for i, s in enumerate(segs):
        by_start[(s[0], s[1])].append(i)
    used, out = [False] * len(segs), []
    for i, seg in enumerate(segs):
        if used[i]:
            continue
        used[i] = True
        cmds, cur = [], seg
        while True:
            cmds.append(cur)
            nxt = next((j for j in by_start[(cur[4], cur[5])] if not used[j]), None)
            if nxt is None:
                break
            used[nxt] = True
            cur = segs[nxt]
        out.append(cmds)
    return out


def emit(subpaths, dx, dy, close):
    def pt(px, py):
        return "%s %s" % (num(px / 20 + dx), num(py / 20 + dy))

    out = []
    for cmds in subpaths:
        p = "M" + pt(cmds[0][0], cmds[0][1])
        for c in cmds:
            p += ("L" + pt(c[4], c[5])) if c[2] is None else ("Q" + pt(c[2], c[3]) + " " + pt(c[4], c[5]))
        if close and (cmds[-1][4], cmds[-1][5]) == (cmds[0][0], cmds[0][1]):
            p += "Z"
        out.append(p)
    return "".join(out)


def shape_parts(groups, dx, dy):
    fills, strokes = [], defaultdict(list)
    for fillstyles, lines, edges in groups:
        per_fill, per_line = defaultdict(list), defaultdict(list)
        for f0, f1, ln, x0, y0, cx, cy, x1, y1 in edges:
            if f1:
                per_fill[f1].append((x0, y0, cx, cy, x1, y1))
            if f0:
                per_fill[f0].append((x1, y1, cx, cy, x0, y0))
            if ln:
                per_line[ln].append((x0, y0, cx, cy, x1, y1))
        for fi in sorted(per_fill):
            assert fillstyles[fi - 1]["t"] == "solid", "cat shapes are solid silhouettes"
            fills.append(emit(chain(per_fill[fi]), dx, dy, True))
        for li in sorted(per_line):
            strokes[lines[li - 1]["w"] / 20].append(emit(chain(per_line[li]), dx, dy, False))
    return fills, strokes


HEADS = {13: "front", 20: "side"}


def extract(swf_path):
    data = load_swf(swf_path)
    shapes, sprites = {}, {}
    for code, pos, length in iter_tags(data, header_end(data), len(data)):
        ver = {2: 1, 22: 2, 32: 3, 83: 4}.get(code)
        if ver:
            sid, groups = parse_shape(data, pos, ver)
            shapes[sid] = groups
        elif code == 39:
            sid = struct.unpack_from("<H", data, pos)[0]
            sprites[sid] = display_lists(parse_timeline(data, pos + 4, pos + length))

    def frame(sprite, idx):
        fills, strokes, head = [], defaultdict(list), None
        layers = sprites[sprite][idx]
        for depth in sorted(layers):
            obj = layers[depth]
            a, b, c, d, tx, ty = obj.get("m", [1, 0, 0, 1, 0, 0])
            assert (a, b, c, d) == (1, 0, 0, 1), "cat layers are translate-only"
            dx, dy = tx / 20, ty / 20
            fs, ss = shape_parts(shapes[obj["id"]], dx, dy)
            fills += fs
            for w, paths in ss.items():
                strokes[w] += paths
            if obj["id"] in HEADS:
                head = (HEADS[obj["id"]], dx, dy)
        return {
            "fill": fills,
            "stroke": [(w, "".join(p)) for w, p in sorted(strokes.items())],
            "head": head,
        }

    return {
        "rest": frame(18, 0),
        "trapped": frame(18, 1),
        "W": [frame(25, i) for i in range(7)],
        "SW": [frame(18, i) for i in range(7)],
        "NW": [frame(31, i) for i in range(7)],
    }


def ts_frame(fr, ind):
    kind, hx, hy = fr["head"]
    lines = [ind + "{", ind + "  fill: ["]
    lines += [ind + '    "%s",' % p for p in fr["fill"]]
    lines += [ind + "  ],", ind + "  stroke: ["]
    lines += [ind + '    { w: %s, d: "%s" },' % (num(w), d) for w, d in fr["stroke"]]
    lines += [ind + "  ],", ind + '  head: { kind: "%s", dx: %s, dy: %s },' % (kind, num(hx), num(hy)), ind + "}"]
    return "\n".join(lines)


PREAMBLE = """// AUTO-GENERATED from the original Chat Noir Flash movie (chatnoir.swf) by
// scripts/extract-chat-noir-cat.py. Do not edit by hand.
//
// Coordinates are SWF pixels with the origin at the starting cell's center. The
// native sprites face left; mirror them horizontally for E / NE / SE hops.
// Original grid pitch: 34px between columns, 26px between rows, 24 fps.

export type CatHeadKind = "front" | "side";

export interface CatFrame {
  /** Solid body masses (head, torso, haunches); fill-rule evenodd. */
  fill: readonly string[];
  /** Limbs and tail as round-capped strokes, grouped by width. */
  stroke: readonly { w: number; d: string }[];
  /** Where the head symbol sits this frame, used to anchor the eyes. */
  head: { kind: CatHeadKind; dx: number; dy: number };
}

export type NativeHopDir = "W" | "SW" | "NW";

export const SWF_FPS = 24;
export const SWF_COL_PITCH = 34;
export const SWF_ROW_PITCH = 26;
"""


def main():
    if len(sys.argv) != 3:
        raise SystemExit(__doc__)
    frames = extract(sys.argv[1])
    out = [PREAMBLE]
    out.append("/** Resting pose shown between hops. */")
    out.append("export const CAT_REST: CatFrame = %s;\n" % ts_frame(frames["rest"], ""))
    out.append("/** Crouched pose the original shows once the cat is surrounded. */")
    out.append("export const CAT_TRAPPED: CatFrame = %s;\n" % ts_frame(frames["trapped"], ""))
    out.append("/** Hop sprites: frame 0 turns toward the target, 1-6 crouch, launch, fly and land. */")
    out.append("export const CAT_HOP_FRAMES: Record<NativeHopDir, readonly CatFrame[]> = {")
    for key in ("W", "SW", "NW"):
        out.append("  %s: [" % key)
        out += [ts_frame(fr, "    ") + "," for fr in frames[key]]
        out.append("  ],")
    out.append("};\n")
    with open(sys.argv[2], "w") as fh:
        fh.write("\n".join(out))
    print("wrote", sys.argv[2])


if __name__ == "__main__":
    main()
