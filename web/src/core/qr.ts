/* Pure QR Code encoder (ISO/IEC 18004), byte mode, error-correction level M, versions 1–10.
   Zero dependencies and no browser APIs so core can use it and unit tests can decode it back.
   Used to draw the desktop's phone-pairing link as crisp SVG that a phone camera can scan. */

export interface QrCode {
  version: number;
  size: number;
  /** Row-major modules: grid[row][col] true = dark module. */
  modules: boolean[][];
}

interface RsSpec {
  ecPerBlock: number;
  /** [count, dataCodewordsPerBlock][] groups. */
  groups: [number, number][];
}

/** EC level M parameters for versions 1–10 (Table 9 of ISO/IEC 18004). */
const RS_M: RsSpec[] = [
  { ecPerBlock: 10, groups: [[1, 16]] },
  { ecPerBlock: 16, groups: [[1, 28]] },
  { ecPerBlock: 26, groups: [[1, 44]] },
  { ecPerBlock: 18, groups: [[2, 32]] },
  { ecPerBlock: 24, groups: [[2, 43]] },
  { ecPerBlock: 16, groups: [[4, 27]] },
  { ecPerBlock: 18, groups: [[4, 31]] },
  { ecPerBlock: 22, groups: [[2, 38], [2, 39]] },
  { ecPerBlock: 22, groups: [[3, 36], [2, 37]] },
  { ecPerBlock: 26, groups: [[4, 43], [1, 44]] },
];

const ALIGN_POS: number[][] = [
  [],
  [6, 18],
  [6, 22],
  [6, 26],
  [6, 30],
  [6, 34],
  [6, 22, 38],
  [6, 24, 42],
  [6, 26, 46],
  [6, 28, 50],
];

const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    EXP[i] = x;
    LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255]!;
})();

const gfMul = (a: number, b: number): number => (a === 0 || b === 0 ? 0 : EXP[LOG[a]! + LOG[b]!]!);

function rsGenerator(degree: number): number[] {
  let poly = [1];
  for (let i = 0; i < degree; i++) {
    const next = new Array<number>(poly.length + 1).fill(0);
    for (let j = 0; j < poly.length; j++) {
      next[j]! ^= poly[j]!;
      next[j + 1]! ^= gfMul(poly[j]!, EXP[i]!);
    }
    poly = next;
  }
  return poly;
}

/** Reed–Solomon parity bytes for data. Exported for tests that check syndromes. */
export function rsParity(data: readonly number[], degree: number): number[] {
  const gen = rsGenerator(degree);
  const rem = data.concat(new Array<number>(degree).fill(0));
  for (let i = 0; i < data.length; i++) {
    const factor = rem[i]!;
    if (factor === 0) continue;
    for (let j = 0; j < gen.length; j++) rem[i + j]! ^= gfMul(gen[j]!, factor);
  }
  return rem.slice(data.length);
}

function bchRemainder(value: number, bits: number, poly: number, shift: number): number {
  let d = value << shift;
  const bitLen = (n: number): number => (n === 0 ? 0 : 32 - Math.clz32(n));
  while (bitLen(d) - bitLen(poly) >= 0) d ^= poly << (bitLen(d) - bitLen(poly));
  return ((value << shift) | d) ^ (shift === 10 ? 0x5412 : 0);
}

const formatBits = (mask: number): number => bchRemainder((0 << 3) | (mask & 7), 15, 0x537, 10);
const versionBits = (version: number): number => bchRemainder(version, 18, 0x1f25, 12);

class BitWriter {
  bits: number[] = [];
  push(value: number, count: number): void {
    for (let i = count - 1; i >= 0; i--) this.bits.push((value >>> i) & 1);
  }
}

function buildCodewords(text: string, version: number): number[] {
  const spec = RS_M[version - 1]!;
  const capData = spec.groups.reduce((sum, [count, dc]) => sum + count * dc, 0);
  const bytes = Array.from(new TextEncoder().encode(text));
  const bw = new BitWriter();
  bw.push(0b0100, 4);
  bw.push(bytes.length, version < 10 ? 8 : 16);
  for (const b of bytes) bw.push(b, 8);
  const capBits = capData * 8;
  bw.push(0, Math.min(4, capBits - bw.bits.length));
  while (bw.bits.length % 8 !== 0) bw.bits.push(0);
  const data: number[] = [];
  for (let i = 0; i < bw.bits.length; i += 8) {
    let v = 0;
    for (let j = 0; j < 8; j++) v = (v << 1) | bw.bits[i + j]!;
    data.push(v);
  }
  for (let pad = 0xec; data.length < capData; pad ^= 0xec ^ 0x11) data.push(pad);

  // Split into RS blocks, add parity, then interleave.
  const blocks: { data: number[]; ec: number[] }[] = [];
  let offset = 0;
  for (const [count, dc] of spec.groups) {
    for (let k = 0; k < count; k++) {
      const chunk = data.slice(offset, offset + dc);
      offset += dc;
      blocks.push({ data: chunk, ec: rsParity(chunk, spec.ecPerBlock) });
    }
  }
  const out: number[] = [];
  const maxData = Math.max(...blocks.map((b) => b.data.length));
  for (let col = 0; col < maxData; col++) {
    for (const b of blocks) if (col < b.data.length) out.push(b.data[col]!);
  }
  for (let col = 0; col < spec.ecPerBlock; col++) {
    for (const b of blocks) out.push(b.ec[col]!);
  }
  return out;
}

function maskBit(mask: number, r: number, c: number): boolean {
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

function penalty(m: boolean[][]): number {
  const size = m.length;
  let score = 0;
  const lines: boolean[][] = [...m];
  for (let c = 0; c < size; c++) {
    const col: boolean[] = [];
    for (let r = 0; r < size; r++) col.push(m[r]![c]!);
    lines.push(col);
  }
  for (const line of lines) {
    let run = 1;
    for (let i = 1; i < size; i++) {
      if (line[i] === line[i - 1]) run++;
      else {
        if (run >= 5) score += 3 + (run - 5);
        run = 1;
      }
    }
    if (run >= 5) score += 3 + (run - 5);
    for (let i = 0; i + 11 <= size; i++) {
      // 0000 + 1011101 or 1011101 + 0000 (finder-like ratio with quiet margin)
      let ones = 0;
      for (let k = i + 4; k < i + 11; k++) if (line[k]) ones++;
      let exactA = true;
      let exactB = true;
      for (let k = 0; k < 11; k++) {
        const bit = line[i + k] ? 1 : 0;
        if (bit !== [0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 1][k]) exactA = false;
        if (bit !== [1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0][k]) exactB = false;
      }
      if (exactA || exactB) score += 40;
      void ones;
    }
  }
  for (let r = 0; r < size - 1; r++) {
    for (let c = 0; c < size - 1; c++) {
      const v = m[r]![c];
      if (m[r]![c + 1] === v && m[r + 1]![c] === v && m[r + 1]![c + 1] === v) score += 3;
    }
  }
  let dark = 0;
  for (const row of m) for (const v of row) if (v) dark++;
  const total = size * size;
  score += Math.floor(Math.abs(dark * 20 - total * 10) / total) * 10;
  return score;
}

/** Encodes text into a QR matrix. Throws if longer than version 10-M capacity (216 bytes). */
export function encodeQr(text: string): QrCode {
  const byteLen = new TextEncoder().encode(text).length;
  let version = 1;
  while (version <= 10) {
    const dc = RS_M[version - 1]!.groups.reduce((s, [c, n]) => s + c * n, 0);
    const overhead = version < 10 ? 2 : 3;
    if (byteLen + overhead <= dc) break;
    version++;
  }
  if (version > 10) throw new Error('Text is too long for this QR code.');

  const codewords = buildCodewords(text, version);
  const size = 17 + version * 4;
  const grid: boolean[][] = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));
  const func: boolean[][] = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));

  const setF = (row: number, col: number, dark: boolean): void => {
    if (row < 0 || row >= size || col < 0 || col >= size) return;
    grid[row]![col] = dark;
    func[row]![col] = true;
  };

  // Finder patterns + separators.
  const finder = (r0: number, c0: number): void => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = r0 + dr;
        const c = c0 + dc;
        if (r < 0 || r >= size || c < 0 || c >= size) continue;
        const in7 = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const dark = in7 && (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
        setF(r, c, dark);
      }
    }
  };
  finder(0, 0);
  finder(0, size - 7);
  finder(size - 7, 0);

  // Alignment patterns.
  const centers = ALIGN_POS[version - 1]!;
  for (const ar of centers) {
    for (const ac of centers) {
      if (func[ar]![ac]) continue;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const d = Math.max(Math.abs(dr), Math.abs(dc));
          setF(ar + dr, ac + dc, d !== 1);
        }
      }
    }
  }

  // Timing patterns (only non-function cells).
  for (let i = 0; i < size; i++) {
    if (!func[6]![i]) setF(6, i, i % 2 === 0);
    if (!func[i]![6]) setF(i, 6, i % 2 === 0);
  }

  const placeFormat = (mask: number): void => {
    const bits = formatBits(mask);
    const bit = (i: number): boolean => ((bits >>> i) & 1) !== 0;
    for (let i = 0; i <= 5; i++) setF(i, 8, bit(i));
    setF(7, 8, bit(6));
    setF(8, 8, bit(7));
    setF(8, 7, bit(8));
    for (let i = 9; i < 15; i++) setF(8, 14 - i, bit(i));
    for (let i = 0; i < 8; i++) setF(8, size - 1 - i, bit(i));
    for (let i = 8; i < 15; i++) setF(size - 15 + i, 8, bit(i));
    setF(size - 8, 8, true);
  };
  placeFormat(0);

  if (version >= 7) {
    const bits = versionBits(version);
    for (let i = 0; i < 18; i++) {
      const dark = ((bits >>> i) & 1) !== 0;
      const a = Math.floor(i / 3);
      const b = size - 11 + (i % 3);
      setF(a, b, dark);
      setF(b, a, dark);
    }
  }

  // Data codewords in standard zigzag order.
  const dataBits: number[] = [];
  for (const byte of codewords) for (let i = 7; i >= 0; i--) dataBits.push((byte >>> i) & 1);
  let idx = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    const upward = ((right + 1) & 2) === 0;
    for (let vert = 0; vert < size; vert++) {
      const row = upward ? size - 1 - vert : vert;
      for (let j = 0; j < 2; j++) {
        const col = right - j;
        if (!func[row]![col]) {
          const bit = idx < dataBits.length ? dataBits[idx++]! : 0;
          grid[row]![col] = bit === 1;
        }
      }
    }
  }

  let bestMask = 0;
  let bestScore = Infinity;
  for (let mask = 0; mask < 8; mask++) {
    const candidate = grid.map((row, r) => row.map((v, c) => (func[r]![c] ? v : v !== maskBit(mask, r, c))));
    placeFormatOn(candidate, mask);
    const s = penalty(candidate);
    if (s < bestScore) {
      bestScore = s;
      bestMask = mask;
    }
  }

  const finalModules = grid.map((row, r) => row.map((v, c) => (func[r]![c] ? v : v !== maskBit(bestMask, r, c))));
  // Apply format bits to final matrix.
  const applyFormat = (m: boolean[][]): void => {
    const bits = formatBits(bestMask);
    const bit = (i: number): boolean => ((bits >>> i) & 1) !== 0;
    const put = (row: number, col: number, v: boolean): void => { m[row]![col] = v; };
    for (let i = 0; i <= 5; i++) put(i, 8, bit(i));
    put(7, 8, bit(6));
    put(8, 8, bit(7));
    put(8, 7, bit(8));
    for (let i = 9; i < 15; i++) put(8, 14 - i, bit(i));
    for (let i = 0; i < 8; i++) put(8, size - 1 - i, bit(i));
    for (let i = 8; i < 15; i++) put(size - 15 + i, 8, bit(i));
    put(size - 8, 8, true);
  };
  applyFormat(finalModules);

  return { version, size, modules: finalModules };
}

function placeFormatOn(m: boolean[][], mask: number): void {
  const size = m.length;
  const bits = formatBits(mask);
  const bit = (i: number): boolean => ((bits >>> i) & 1) !== 0;
  const put = (row: number, col: number, v: boolean): void => { m[row]![col] = v; };
  for (let i = 0; i <= 5; i++) put(i, 8, bit(i));
  put(7, 8, bit(6));
  put(8, 8, bit(7));
  put(8, 7, bit(8));
  for (let i = 9; i < 15; i++) put(8, 14 - i, bit(i));
  for (let i = 0; i < 8; i++) put(8, size - 1 - i, bit(i));
  for (let i = 8; i < 15; i++) put(size - 15 + i, 8, bit(i));
  put(size - 8, 8, true);
}

/** Crisp inline SVG string built only from our own matrix numbers (no user text inside SVG). */
export function qrSvg(text: string, modulePx = 4): string {
  const qr = encodeQr(text);
  const quiet = 4;
  const span = qr.size + quiet * 2;
  let d = '';
  for (let r = 0; r < qr.size; r++) {
    const row = qr.modules[r]!;
    let c = 0;
    while (c < qr.size) {
      if (!row[c]) { c++; continue; }
      const start = c;
      while (c < qr.size && row[c]) c++;
      const w = c - start;
      d += `M${start + quiet} ${r + quiet}h${w}v1h-${w}z`;
    }
  }
  const px = span * modulePx;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${span} ${span}" width="${px}" height="${px}" shape-rendering="crispEdges" role="img" aria-label="QR code link"><rect width="${span}" height="${span}" fill="#ffffff"/><path d="${d}" fill="#111111"/></svg>`;
}
