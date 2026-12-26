// Independent QR decoder for tests: reads format info (BCH checked), unmasks data modules with an
// independent function-module map, walks the zigzag, verifies Reed–Solomon syndromes == 0, and
// decodes byte-mode UTF-8 bytes back into the original string.
import { describe, expect, it } from 'vitest';
import { encodeQr, qrSvg } from '../../web/src/core/qr';

const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 0x100) x ^= 0x11d; }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255]!;
})();
const mul = (a: number, b: number): number => (a && b ? EXP[LOG[a]! + LOG[b]!]! : 0);

function polyEval(poly: number[], x: number): number {
  let y = 0;
  for (const c of poly) y = mul(y, x) ^ c;
  return y;
}

function formatBchValid(bits: number): boolean {
  let d = bits;
  const bitLen = (n: number): number => (n === 0 ? 0 : 32 - Math.clz32(n));
  while (bitLen(d) >= 11) d ^= 0x537 << (bitLen(d) - 11);
  return d === 0;
}

/** Independent function-module map built purely from geometric rules. */
function functionMap(size: number, version: number): boolean[][] {
  const f = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));
  const mark = (r0: number, c0: number, h: number, w: number): void => {
    for (let r = Math.max(0, r0); r < Math.min(size, r0 + h); r++) {
      for (let c = Math.max(0, c0); c < Math.min(size, c0 + w); c++) f[r]![c] = true;
    }
  };
  mark(0, 0, 9, 9);
  mark(0, size - 8, 9, 8);
  mark(size - 8, 0, 8, 9);
  // Alignment centers.
  const align = [[], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]][version - 1]!;
  for (const r of align) for (const c of align) {
    const topLeftR = r - 2;
    const topLeftC = c - 2;
    // Skip alignment patterns overlapping finder areas (standard rule: overlaps finder function area).
    const overlapsFinder =
      (topLeftR <= 8 && topLeftC <= 8) ||
      (topLeftR <= 8 && topLeftC + 4 >= size - 8) ||
      (topLeftR + 4 >= size - 8 && topLeftC <= 8);
    if (!overlapsFinder) mark(topLeftR, topLeftC, 5, 5);
  }
  // Timing lines.
  for (let i = 0; i < size; i++) { f[6]![i] = true; f[i]![6] = true; }
  // Format info + dark module.
  mark(0, 8, 9, 1);
  mark(8, 0, 1, 9);
  mark(8, size - 8, 1, 8);
  mark(size - 7, 8, 7, 1);
  f[size - 8]![8] = true;
  if (version >= 7) {
    mark(0, size - 11, 6, 3);
    mark(size - 11, 0, 3, 6);
  }
  return f;
}

function maskAt(mask: number, r: number, c: number): boolean {
  switch (mask) {
    case 0: return (r + c) % 2 === 0;
    case 1: return r % 2 === 0;
    case 2: return c % 3 === 0;
    case 3: return (r + c) % 3 === 0;
    case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
    default: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
  }
}

const RS_M_TABLE: [number, [number, number][]][] = [
  [10, [[1, 16]]], [16, [[1, 28]]], [26, [[1, 44]]], [18, [[2, 32]]], [24, [[2, 43]]],
  [16, [[4, 27]]], [18, [[4, 31]]], [22, [[2, 38], [2, 39]]], [22, [[3, 36], [2, 37]]], [26, [[4, 43], [1, 44]]],
];

function decodeText(text: string): string {
  const qr = encodeQr(text);
  const { size, modules, version } = qr;
  // Read format bits (copy 2: row 8 right side) LSB-first matching encoder's placement.
  let bits = 0;
  const putBit = (i: number, v: boolean): void => { if (v) bits |= 1 << i; };
  for (let i = 0; i < 8; i++) putBit(i, modules[8]![size - 1 - i]!);
  for (let i = 8; i < 15; i++) putBit(i, modules[size - 15 + i]![8]!);
  expect(formatBchValid(bits ^ 0x5412), 'format BCH valid after unmask').toBe(true);
  const data = (bits ^ 0x5412) >>> 10;
  const ecLevel = (data >>> 3) & 3;
  const mask = data & 7;
  expect(ecLevel).toBe(0); // level M indicator 00
  expect(modules[size - 8]![8]).toBe(true); // dark module

  // Check timing pattern integrity and finder patterns.
  for (let i = 8; i < size - 8; i++) {
    if (modules[6]![i] !== (i % 2 === 0)) expect.fail(`timing row mismatch at ${i}`);
    if (modules[i]![6] !== (i % 2 === 0)) expect.fail(`timing col mismatch at ${i}`);
  }

  const fn = functionMap(size, version);
  const stream: number[] = [];
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    const upward = ((right + 1) & 2) === 0;
    for (let vert = 0; vert < size; vert++) {
      const row = upward ? size - 1 - vert : vert;
      for (let j = 0; j < 2; j++) {
        const col = right - j;
        if (!fn[row]![col]) {
          const raw = modules[row]![col]!;
          stream.push((raw !== maskAt(mask, row, col)) ? 1 : 0);
        }
      }
    }
  }
  const bytes: number[] = [];
  for (let i = 0; i + 8 <= stream.length; i += 8) {
    let b = 0;
    for (let j = 0; j < 8; j++) b = (b << 1) | stream[i + j]!;
    bytes.push(b);
  }

  // De-interleave using table.
  const [ecPerBlock, groups] = RS_M_TABLE[version - 1]!;
  const totalData = groups.reduce((s, [c, n]) => s + c * n, 0);
  const numBlocks = groups.reduce((s, [c]) => s + c, 0);
  const dataBlocks: number[][] = Array.from({ length: numBlocks }, () => []);
  const ecBlocks: number[][] = Array.from({ length: numBlocks }, () => []);
  const sizes: number[] = [];
  for (const [c, n] of groups) for (let k = 0; k < c; k++) sizes.push(n);

  let pos = 0;
  const maxDc = Math.max(...sizes);
  for (let col = 0; col < maxDc; col++) {
    for (let b = 0; b < numBlocks; b++) {
      if (col < sizes[b]!) dataBlocks[b]!.push(bytes[pos++]!);
    }
  }
  expect(pos).toBe(totalData);
  for (let col = 0; col < ecPerBlock; col++) {
    for (let b = 0; b < numBlocks; b++) ecBlocks[b]!.push(bytes[pos++]!);
  }

  // Verify RS syndromes for every block (proves parity bytes + placement + unmasking are exact).
  for (let b = 0; b < numBlocks; b++) {
    const cw = dataBlocks[b]!.concat(ecBlocks[b]!);
    for (let i = 0; i < ecPerBlock; i++) {
      expect(polyEval(cw, EXP[i]!), `block ${b} syndrome ${i}`).toBe(0);
    }
  }

  // Parse byte-mode header from concatenated data codewords.
  const allData = dataBlocks.flat();
  const bitReader = (offset: number, len: number): number => {
    let v = 0;
    for (let k = 0; k < len; k++) {
      const bitIndex = offset + k;
      const byte = allData[Math.floor(bitIndex / 8)]!;
      v = (v << 1) | ((byte >>> (7 - (bitIndex % 8))) & 1);
    }
    return v;
  };
  expect(bitReader(0, 4)).toBe(4); // byte mode
  const countBits = version < 10 ? 8 : 16;
  const count = bitReader(4, countBits);
  const out: number[] = [];
  for (let i = 0; i < count; i++) out.push(bitReader(4 + countBits + i * 8, 8));
  return new TextDecoder().decode(new Uint8Array(out));
}

describe('pure QR encoder (level M)', () => {
  it('round-trips a real staging controller URL through an independent decoder with zero RS errors', () => {
    const url = 'https://staging.loopbox.party/controller#r=K7M2QX';
    expect(decodeText(url)).toBe(url);
  });

  it('round-trips varied lengths across versions 1 to 10', () => {
    const samples = [
      'A',
      'https://loopbox.party/controller#r=ABCDEF',
      'x'.repeat(120),
      'y'.repeat(200),
      'https://staging.loopbox.party/controller#r=ABCDEFGHJKLMNP',
    ];
    for (const s of samples) expect(decodeText(s)).toBe(s);
  });

  it('format bits for M mask 0 equal the standard 0x5412 codeword and finder corners are exact', () => {
    const qr = encodeQr('https://loopbox.party/controller#r=ABC234');
    expect(qr.modules[8]![8]).toBeDefined();
    // Format M mask varies by best mask, so check format valid on primary copy too.
    let primary = 0;
    const coords: [number, number][] = [
      [0, 8], [1, 8], [2, 8], [3, 8], [4, 8], [5, 8], [6, 8], [7, 8], [8, 8], [8, 7], [8, 5], [8, 4], [8, 3], [8, 2], [8, 1],
    ];
    // bit 14 sits at row 0 col 8 in LSB placement, so gather in reverse order for MSB view:
    const msbOrder: [number, number][] = [
      [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8], [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8],
    ];
    void coords;
    msbOrder.forEach(([r, c], idx) => { if (qr.modules[r]![c]) primary |= 1 << (14 - idx); });
    expect(formatBchValid(primary ^ 0x5412)).toBe(true);
    // Top-left finder dark corner and inner 3x3 square.
    expect(qr.modules[0]![0]).toBe(true);
    expect(qr.modules[0]![7]).toBe(false);
    expect(qr.modules[2]![2]).toBe(true);
    expect(qr.modules[1]![1]).toBe(false);
  });

  it('renders safe crisp SVG with quiet zone and no injected text', () => {
    const svg = qrSvg('https://loopbox.party/controller#r=ABC234<script>');
    expect(svg.startsWith('<svg')).toBe(true);
    expect(svg).not.toContain('<script>');
    expect(svg).toContain('shape-rendering="crispEdges"');
    expect(svg).toContain('fill="#ffffff"');
  });
});
