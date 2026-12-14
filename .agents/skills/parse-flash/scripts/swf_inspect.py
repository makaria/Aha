#!/usr/bin/env python3
"""Zero-dependency SWF inspector: header, tag tree, sprite timelines, and AVM1 disassembly.

Usage:
  python3 swf_inspect.py <file.swf>
  python3 swf_inspect.py <file.swf> --sprite <spriteId>
  python3 swf_inspect.py <file.swf> --avm1 <spriteId> <frame>   # spriteId=0 for main timeline
"""

import argparse
import lzma
import struct
import zlib

TAG_NAMES = {
    0: "End",
    1: "ShowFrame",
    2: "DefineShape",
    4: "PlaceObject",
    5: "RemoveObject",
    6: "DefineBits",
    7: "DefineButton",
    8: "JPEGTables",
    9: "SetBackgroundColor",
    10: "DefineFont",
    11: "DefineText",
    12: "DoAction",
    13: "DefineFontInfo",
    14: "DefineSound",
    15: "StartSound",
    20: "DefineBitsLossless",
    21: "DefineBitsJPEG2",
    22: "DefineShape2",
    24: "Protect",
    26: "PlaceObject2",
    28: "RemoveObject2",
    32: "DefineShape3",
    34: "DefineButton2",
    35: "DefineBitsJPEG3",
    36: "DefineBitsLossless2",
    37: "DefineEditText",
    39: "DefineSprite",
    41: "ProductInfo",
    43: "FrameLabel",
    46: "DefineMorphShape",
    48: "DefineFont2",
    56: "ExportAssets",
    62: "DefineFontInfo2",
    65: "ScriptLimits",
    66: "SetTabIndex",
    69: "FileAttributes",
    70: "PlaceObject3",
    73: "DefineFontAlignZones",
    75: "DefineFont3",
    76: "SymbolClass",
    77: "Metadata",
    82: "DoABC",
    83: "DefineShape4",
    84: "DefineMorphShape2",
    86: "DefineSceneAndFrameLabelData",
    88: "DefineFontName",
}

ID_TAGS = {2, 6, 7, 10, 11, 14, 20, 21, 22, 32, 34, 35, 36, 37, 39, 46, 48, 75, 83, 84}

AVM1_OPS = {
    0x06: "play",
    0x07: "stop",
    0x0A: "add",
    0x0B: "sub",
    0x0C: "mul",
    0x0D: "div",
    0x12: "not",
    0x17: "pop",
    0x1C: "getvar",
    0x1D: "setvar",
    0x26: "trace",
    0x3C: "deflocal",
    0x3D: "callfunc",
    0x3E: "return",
    0x40: "new",
    0x42: "initarray",
    0x47: "add2",
    0x48: "less2",
    0x49: "eq2",
    0x4E: "getmember",
    0x4F: "setmember",
    0x50: "incr",
    0x51: "decr",
    0x52: "callmethod",
    0x81: "gotoFrame",
    0x88: "constpool",
    0x8C: "gotoLabel",
    0x8E: "deffunc2",
    0x96: "push",
    0x99: "jump",
    0x9B: "deffunc",
    0x9D: "if",
    0x9F: "gotoFrame2",
}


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


def load_swf(path):
    raw = open(path, "rb").read()
    sig = raw[:3]
    if sig == b"FWS":
        return raw
    if sig == b"CWS":
        return raw[:8] + zlib.decompress(raw[8:])
    if sig == b"ZWS":
        # ZWS: 8-byte SWF header + 4-byte compressed len + 5-byte LZMA props + LZMA stream
        return raw[:8] + lzma.decompress(raw[12:])
    raise SystemExit(f"Unsupported SWF signature: {sig!r}")


def parse_header(data):
    version = data[3]
    b = Bits(data, 8)
    xmin, xmax, ymin, ymax = b.rect()
    fps_frac = b.u8()
    fps_int = b.u8()
    frame_count = b.u16()
    return {
        "version": version,
        "length": len(data),
        "rect_px": (xmin / 20.0, xmax / 20.0, ymin / 20.0, ymax / 20.0),
        "fps": fps_int + fps_frac / 256.0,
        "frames": frame_count,
        "body_start": b.pos,
    }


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


def parse_exports(data, pos):
    count = struct.unpack_from("<H", data, pos)[0]
    q = pos + 2
    items = []
    for _ in range(count):
        cid = struct.unpack_from("<H", data, q)[0]
        q += 2
        end = data.index(b"\0", q)
        items.append((cid, data[q:end].decode("latin1", errors="replace")))
        q = end + 1
    return items


def dump_tags(data, start, end, indent=""):
    for code, pos, length in iter_tags(data, start, end):
        extra = ""
        if code in ID_TAGS:
            extra = f" id={struct.unpack_from('<H', data, pos)[0]}"
        elif code == 43:
            extra = " " + data[pos : pos + length].split(b"\0")[0].decode("latin1", errors="replace")
        elif code in (56, 76):
            extra = " " + str(parse_exports(data, pos))
        print(f"{indent}{TAG_NAMES.get(code, str(code))} {length}{extra}")
        if code == 39:
            dump_tags(data, pos + 4, pos + length, indent + "    ")


def parse_place(data, pos, ver=2):
    b = Bits(data, pos)
    flags = b.u8()
    if ver == 3:
        b.u8()
    rec = {"depth": b.u16(), "move": bool(flags & 1)}
    if flags & 2:
        rec["id"] = b.u16()
    if flags & 4:
        rec["m"] = b.matrix()
    if flags & 8:
        b.cxform()
    if flags & 16:
        rec["ratio"] = b.u16()
    if flags & 32:
        end = data.index(b"\0", b.pos)
        rec["name"] = data[b.pos : end].decode("latin1", errors="replace")
        b.pos = end + 1
    return rec


def parse_timeline(data, start, end):
    frames, cur, labels, actions = [], [], {}, {}
    for code, pos, length in iter_tags(data, start, end):
        if code == 26:
            cur.append(("place", parse_place(data, pos, 2)))
        elif code == 70:
            cur.append(("place", parse_place(data, pos, 3)))
        elif code == 28:
            cur.append(("remove", struct.unpack_from("<H", data, pos)[0]))
        elif code == 5:
            cur.append(("remove", struct.unpack_from("<H", data, pos + 2)[0]))
        elif code == 43:
            labels[len(frames)] = data[pos : pos + length].split(b"\0")[0].decode(
                "latin1", errors="replace"
            )
        elif code == 12:
            actions.setdefault(len(frames), []).append(data[pos : pos + length])
        elif code == 1:
            frames.append(cur)
            cur = []
    return frames, labels, actions


def simulate_display(frames):
    dl, out = {}, []
    for ops in frames:
        for op, arg in ops:
            if op == "remove":
                dl.pop(arg, None)
            else:
                depth = arg["depth"]
                obj = dict(dl.get(depth, {})) if arg["move"] else {}
                for key in ("id", "m", "name", "ratio"):
                    if key in arg:
                        obj[key] = arg[key]
                dl[depth] = obj
        out.append({k: dict(v) for k, v in dl.items()})
    return out


def extract_ascii(blob):
    out, cur = [], bytearray()
    for ch in blob:
        if 32 <= ch < 127:
            cur.append(ch)
        else:
            if len(cur) >= 2:
                out.append(cur.decode("ascii"))
            cur.clear()
    if len(cur) >= 2:
        out.append(cur.decode("ascii"))
    return out


def disasm_avm1(blob):
    pool, i, out = [], 0, []
    while i < len(blob):
        op = blob[i]
        i += 1
        if op == 0:
            break
        ln = 0
        if op >= 0x80:
            ln = struct.unpack_from("<H", blob, i)[0]
            i += 2
        body = blob[i : i + ln]
        i += ln
        name = AVM1_OPS.get(op, hex(op))
        if op == 0x88:
            n = struct.unpack_from("<H", body, 0)[0]
            pool = [p.decode("latin1", errors="replace") for p in body[2:].split(b"\0")[:n]]
            out.append(f"constpool {n}")
        elif op == 0x96:
            j, vals = 0, []
            while j < len(body):
                t = body[j]
                j += 1
                if t == 0:
                    end = body.index(b"\0", j)
                    vals.append(repr(body[j:end].decode("latin1", errors="replace")))
                    j = end + 1
                elif t == 1:
                    vals.append(str(struct.unpack_from("<f", body, j)[0]))
                    j += 4
                elif t in (2, 3):
                    vals.append("null" if t == 2 else "undef")
                elif t == 4:
                    vals.append(f"r{body[j]}")
                    j += 1
                elif t == 5:
                    vals.append(str(bool(body[j])))
                    j += 1
                elif t == 6:
                    vals.append(str(struct.unpack_from("<d", body[j + 4 : j + 8] + body[j : j + 4], 0)[0]))
                    j += 8
                elif t == 7:
                    vals.append(str(struct.unpack_from("<i", body, j)[0]))
                    j += 4
                elif t == 8:
                    vals.append(f'"{pool[body[j]]}"' if body[j] < len(pool) else f"pool[{body[j]}]")
                    j += 1
                elif t == 9:
                    idx = struct.unpack_from("<H", body, j)[0]
                    vals.append(f'"{pool[idx]}"' if idx < len(pool) else f"pool[{idx}]")
                    j += 2
            out.append("push " + ", ".join(vals))
        elif op in (0x9B, 0x8E):
            end = body.index(b"\0")
            out.append(f"{name} {body[:end].decode('latin1', errors='replace')}")
        elif op in (0x99, 0x9D):
            out.append(f"{name} {struct.unpack_from('<h', body, 0)[0]}")
        elif op == 0x8C:
            out.append("gotoLabel " + body[:-1].decode("latin1", errors="replace"))
        else:
            out.append(name)
    return out


def find_timeline(data, body_start, sprite_id):
    if sprite_id == 0:
        return parse_timeline(data, body_start, len(data))
    for code, pos, length in iter_tags(data, body_start, len(data)):
        if code == 39 and struct.unpack_from("<H", data, pos)[0] == sprite_id:
            return parse_timeline(data, pos + 4, pos + length)
    raise SystemExit(f"Sprite {sprite_id} not found")


def main():
    ap = argparse.ArgumentParser(description="Inspect an Adobe Flash (.swf) binary.")
    ap.add_argument("swf", help="Path to .swf file")
    ap.add_argument("--sprite", type=int, help="Replay display list for sprite ID")
    ap.add_argument("--avm1", nargs=2, type=int, metavar=("SPRITE", "FRAME"), help="Disassemble DoAction")
    args = ap.parse_args()

    data = load_swf(args.swf)
    hdr = parse_header(data)
    if args.sprite is None and args.avm1 is None:
        x0, x1, y0, y1 = hdr["rect_px"]
        print(
            f"SWF v{hdr['version']} | size={hdr['length']}B | stage=({x0:g},{y0:g})..({x1:g},{y1:g})px"
            f" | fps={hdr['fps']:g} | frames={hdr['frames']}"
        )
        dump_tags(data, hdr["body_start"], len(data))
        return

    if args.sprite is not None:
        frames, labels, actions = find_timeline(data, hdr["body_start"], args.sprite)
        print(f"== Sprite {args.sprite}: {len(frames)} frames, labels={labels}")
        for idx, dl in enumerate(simulate_display(frames)):
            summary = {}
            for depth, obj in sorted(dl.items()):
                m = obj.get("m", [1.0, 0.0, 0.0, 1.0, 0, 0])
                m_px = [round(m[0], 3), round(m[1], 3), round(m[2], 3), round(m[3], 3), round(m[4] / 20.0, 1), round(m[5] / 20.0, 1)]
                summary[depth] = (obj.get("id"), m_px, obj.get("name"))
            lbl = f" [{labels[idx]}]" if idx in labels else ""
            print(f"  f{idx:02d}{lbl}: {summary}")
        for fidx, blobs in sorted(actions.items()):
            for b in blobs:
                print(f"  action f{fidx:02d} strings: {extract_ascii(b)}")
        return

    sid, fidx = args.avm1
    _, _, actions = find_timeline(data, hdr["body_start"], sid)
    for b in actions.get(fidx, []):
        print("\n".join(disasm_avm1(b)))


if __name__ == "__main__":
    main()
