/**
 * Shared 6-bit Base64url bit packing helpers (no `=` padding, URL-safe alphabet).
 * Trailing zero bits < 6 per payload are safe when the caller guarantees item widths >= 6
 * or uses an explicit terminator sentinel.
 */
export const B64_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

const B64_DECODE = new Int8Array(128).fill(-1);
for (let i = 0; i < B64_ALPHABET.length; i++) {
  B64_DECODE[B64_ALPHABET.charCodeAt(i)] = i;
}

export class BitWriter {
  private buf = 0;
  private bits = 0;
  private out = "";

  write(value: number, width: number): void {
    for (let i = width - 1; i >= 0; i--) {
      this.buf = (this.buf << 1) | ((value >>> i) & 1);
      this.bits++;
      if (this.bits === 6) {
        this.out += B64_ALPHABET[this.buf];
        this.buf = 0;
        this.bits = 0;
      }
    }
  }

  finish(): string {
    if (this.bits > 0) {
      this.out += B64_ALPHABET[this.buf << (6 - this.bits)];
      this.buf = 0;
      this.bits = 0;
    }
    return this.out;
  }
}

export class BitReader {
  private readonly codes: Uint8Array;
  private readonly totalBits: number;
  private pos = 0;

  constructor(encoded: string) {
    this.codes = new Uint8Array(encoded.length);
    for (let i = 0; i < encoded.length; i++) {
      const cc = encoded.charCodeAt(i);
      const val = cc < 128 ? B64_DECODE[cc] : -1;
      if (val < 0) throw new Error(`Invalid Base64url char at ${i}`);
      this.codes[i] = val;
    }
    this.totalBits = encoded.length * 6;
  }

  remaining(): number {
    return this.totalBits - this.pos;
  }

  read(width: number): number {
    if (this.pos + width > this.totalBits) return -1;
    let val = 0;
    for (let i = 0; i < width; i++) {
      const charIdx = Math.floor(this.pos / 6);
      const bitOffset = 5 - (this.pos % 6);
      val = (val << 1) | ((this.codes[charIdx] >>> bitOffset) & 1);
      this.pos++;
    }
    return val;
  }

  /** Rejects non-zero padding bits left after the logical payload ends. */
  assertZeroPadding(): void {
    while (this.remaining() > 0) {
      if (this.read(1) !== 0) throw new Error("Non-zero trailing padding bits");
    }
  }
}

export function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

export function base64UrlToBytes(str: string): Uint8Array | null {
  if (!str || !/^[A-Za-z0-9_-]+$/.test(str)) return null;
  try {
    const padded = str
      .replace(/-/g, "+")
      .replace(/_/g, "/")
      .padEnd(Math.ceil(str.length / 4) * 4, "=");
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  } catch {
    return null;
  }
}
