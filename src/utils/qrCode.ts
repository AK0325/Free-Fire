/**
 * Self-contained ISO/IEC 18004 QR Code (Byte mode, ECC Level L, Versions 1–10)
 * Generates an exact boolean matrix for rendering crisp, scannable UPI payment QR SVGs.
 */

// GF(256) exp/log tables with primitive polynomial 0x11d
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i += 1) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i += 1) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree: number): Uint8Array {
  let poly = new Uint8Array([1]);
  for (let i = 0; i < degree; i += 1) {
    const next = new Uint8Array(poly.length + 1);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j += 1) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function rsComputeRemainder(data: Uint8Array, ecCount: number): Uint8Array {
  const gen = rsGeneratorPoly(ecCount);
  const rem = new Uint8Array(ecCount);
  for (let i = 0; i < data.length; i += 1) {
    const factor = data[i] ^ rem[0];
    rem.copyWithin(0, 1);
    rem[ecCount - 1] = 0;
    for (let j = 0; j < ecCount; j += 1) {
      rem[j] ^= gfMul(gen[j + 1], factor);
    }
  }
  return rem;
}

interface VersionSpec {
  version: number;
  totalDataBytes: number;
  ecPerBlock: number;
  blocks: Array<[count: number, dataBytes: number]>;
  align: number[];
}

// ISO/IEC 18004 Level L specifications for Versions 1 through 10 (up to 271 bytes)
const VERSION_SPECS: VersionSpec[] = [
  { version: 1, totalDataBytes: 19, ecPerBlock: 7, blocks: [[1, 19]], align: [] },
  { version: 2, totalDataBytes: 34, ecPerBlock: 10, blocks: [[1, 34]], align: [6, 18] },
  { version: 3, totalDataBytes: 55, ecPerBlock: 15, blocks: [[1, 55]], align: [6, 22] },
  { version: 4, totalDataBytes: 80, ecPerBlock: 20, blocks: [[1, 80]], align: [6, 26] },
  { version: 5, totalDataBytes: 108, ecPerBlock: 26, blocks: [[1, 108]], align: [6, 30] },
  { version: 6, totalDataBytes: 136, ecPerBlock: 18, blocks: [[2, 68]], align: [6, 34] },
  { version: 7, totalDataBytes: 156, ecPerBlock: 20, blocks: [[2, 78]], align: [6, 22, 38] },
  { version: 8, totalDataBytes: 194, ecPerBlock: 24, blocks: [[2, 97]], align: [6, 24, 42] },
  { version: 9, totalDataBytes: 232, ecPerBlock: 30, blocks: [[2, 116]], align: [6, 26, 46] },
  { version: 10, totalDataBytes: 274, ecPerBlock: 18, blocks: [[2, 68], [2, 69]], align: [6, 28, 50] },
];

// Precomputed BCH(15,5) format strings for Level L (01) and masks 0..7 (XOR 0x5412)
const FORMAT_BITS_L = [
  0x77c4, 0x72f3, 0x7daa, 0x789d, 0x662f, 0x6318, 0x6c41, 0x6976,
];

// Precomputed BCH(18,6) version info bits for Versions 7..10
const VERSION_INFO_BITS: Record<number, number> = {
  7: 0x07c94,
  8: 0x085bc,
  9: 0x09a99,
  10: 0x0a4d3,
};

function chooseVersion(byteLen: number): VersionSpec {
  for (const spec of VERSION_SPECS) {
    const countBits = spec.version <= 9 ? 8 : 16;
    const overheadBits = 4 + countBits;
    const capacityBytes = Math.floor((spec.totalDataBytes * 8 - overheadBits) / 8);
    if (byteLen <= capacityBytes) return spec;
  }
  return VERSION_SPECS[VERSION_SPECS.length - 1];
}

function encodeCodewords(bytes: Uint8Array, spec: VersionSpec): Uint8Array {
  const bitBuf: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i -= 1) {
      bitBuf.push((val >>> i) & 1);
    }
  };

  const countBits = spec.version <= 9 ? 8 : 16;
  const maxBytes = Math.floor((spec.totalDataBytes * 8 - (4 + countBits)) / 8);
  const payload = bytes.slice(0, maxBytes);

  pushBits(0b0100, 4); // Byte mode
  pushBits(payload.length, countBits);
  for (let i = 0; i < payload.length; i += 1) {
    pushBits(payload[i], 8);
  }

  const totalDataBits = spec.totalDataBytes * 8;
  const termLen = Math.min(4, totalDataBits - bitBuf.length);
  pushBits(0, termLen);
  while (bitBuf.length % 8 !== 0) bitBuf.push(0);

  const data = new Uint8Array(spec.totalDataBytes);
  let byteIdx = 0;
  for (let i = 0; i < bitBuf.length; i += 8) {
    let b = 0;
    for (let j = 0; j < 8; j += 1) {
      b = (b << 1) | bitBuf[i + j];
    }
    data[byteIdx++] = b;
  }

  const padBytes = [0xec, 0x11];
  let padIdx = 0;
  while (byteIdx < spec.totalDataBytes) {
    data[byteIdx++] = padBytes[padIdx % 2];
    padIdx += 1;
  }

  // Split into RS blocks and interleave
  const dataBlocks: Uint8Array[] = [];
  const ecBlocks: Uint8Array[] = [];
  let offset = 0;
  for (const [count, blockDataLen] of spec.blocks) {
    for (let b = 0; b < count; b += 1) {
      const slice = data.slice(offset, offset + blockDataLen);
      offset += blockDataLen;
      dataBlocks.push(slice);
      ecBlocks.push(rsComputeRemainder(slice, spec.ecPerBlock));
    }
  }

  const maxDataBlockLen = Math.max(...dataBlocks.map((b) => b.length));
  const out: number[] = [];
  for (let i = 0; i < maxDataBlockLen; i += 1) {
    for (const block of dataBlocks) {
      if (i < block.length) out.push(block[i]);
    }
  }
  for (let i = 0; i < spec.ecPerBlock; i += 1) {
    for (const block of ecBlocks) {
      out.push(block[i]);
    }
  }
  return new Uint8Array(out);
}

function buildMatrix(spec: VersionSpec, codewords: Uint8Array): boolean[][] {
  const size = spec.version * 4 + 17;
  const modules: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));
  const isFunc: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));

  const setFunc = (r: number, c: number, val: boolean) => {
    if (r < 0 || r >= size || c < 0 || c >= size) return;
    modules[r][c] = val;
    isFunc[r][c] = true;
  };

  // Finder patterns + separators
  const drawFinder = (top: number, left: number) => {
    for (let dr = -1; dr <= 7; dr += 1) {
      for (let dc = -1; dc <= 7; dc += 1) {
        const r = top + dr;
        const c = left + dc;
        if (r < 0 || r >= size || c < 0 || c >= size) continue;
        const inBorder = dr === 0 || dr === 6 || dc === 0 || dc === 6;
        const inCenter = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
        const inPattern = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        setFunc(r, c, inPattern && (inBorder || inCenter));
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  // Alignment patterns
  const alignCoords = spec.align;
  for (let i = 0; i < alignCoords.length; i += 1) {
    for (let j = 0; j < alignCoords.length; j += 1) {
      if (
        (i === 0 && j === 0) ||
        (i === 0 && j === alignCoords.length - 1) ||
        (i === alignCoords.length - 1 && j === 0)
      ) {
        continue;
      }
      const cr = alignCoords[i];
      const cc = alignCoords[j];
      for (let dr = -2; dr <= 2; dr += 1) {
        for (let dc = -2; dc <= 2; dc += 1) {
          const dist = Math.max(Math.abs(dr), Math.abs(dc));
          setFunc(cr + dr, cc + dc, dist !== 1);
        }
      }
    }
  }

  // Timing patterns
  for (let i = 8; i < size - 8; i += 1) {
    if (!isFunc[6][i]) setFunc(6, i, i % 2 === 0);
    if (!isFunc[i][6]) setFunc(i, 6, i % 2 === 0);
  }

  // Dark module
  setFunc(size - 8, 8, true);

  // Reserve format info cells
  for (let i = 0; i <= 8; i += 1) {
    if (!isFunc[8][i]) setFunc(8, i, false);
    if (!isFunc[i][8]) setFunc(i, 8, false);
  }
  for (let i = size - 8; i < size; i += 1) {
    if (!isFunc[8][i]) setFunc(8, i, false);
    if (!isFunc[i][8]) setFunc(i, 8, false);
  }

  // Version info (Version >= 7)
  const vBits = VERSION_INFO_BITS[spec.version];
  if (vBits !== undefined) {
    for (let i = 0; i < 18; i += 1) {
      const bit = ((vBits >>> i) & 1) === 1;
      const a = Math.floor(i / 3);
      const b = (i % 3) + size - 11;
      setFunc(a, b, bit);
      setFunc(b, a, bit);
    }
  }

  // Place data bits in zigzag columns
  let bitIndex = 0;
  const totalBits = codewords.length * 8;
  let upward = true;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert += 1) {
      const r = upward ? size - 1 - vert : vert;
      for (let j = 0; j < 2; j += 1) {
        const c = right - j;
        if (!isFunc[r][c]) {
          let dark = false;
          if (bitIndex < totalBits) {
            dark = ((codewords[bitIndex >>> 3] >>> (7 - (bitIndex & 7))) & 1) === 1;
            bitIndex += 1;
          }
          modules[r][c] = dark;
        }
      }
    }
    upward = !upward;
  }

  // Choose best mask (0..7) using penalty heuristic
  const maskPredicate = (mask: number, r: number, c: number): boolean => {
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
  };

  const applyFormat = (grid: boolean[][], mask: number) => {
    const bits = FORMAT_BITS_L[mask];
    const coordsA: Array<[number, number]> = [
      [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8],
      [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8],
    ];
    const coordsB: Array<[number, number]> = [
      [size - 1, 8], [size - 2, 8], [size - 3, 8], [size - 4, 8],
      [size - 5, 8], [size - 6, 8], [size - 7, 8],
      [8, size - 8], [8, size - 7], [8, size - 6], [8, size - 5],
      [8, size - 4], [8, size - 3], [8, size - 2], [8, size - 1],
    ];
    for (let i = 0; i < 15; i += 1) {
      const dark = ((bits >>> (14 - i)) & 1) === 1;
      const [ra, ca] = coordsA[i];
      const [rb, cb] = coordsB[i];
      grid[ra][ca] = dark;
      grid[rb][cb] = dark;
    }
  };

  const penaltyScore = (grid: boolean[][]): number => {
    let score = 0;
    // Run lengths
    for (let r = 0; r < size; r += 1) {
      let runLen = 1;
      for (let c = 1; c < size; c += 1) {
        if (grid[r][c] === grid[r][c - 1]) {
          runLen += 1;
        } else {
          if (runLen >= 5) score += runLen - 2;
          runLen = 1;
        }
      }
      if (runLen >= 5) score += runLen - 2;
    }
    for (let c = 0; c < size; c += 1) {
      let runLen = 1;
      for (let r = 1; r < size; r += 1) {
        if (grid[r][c] === grid[r - 1][c]) {
          runLen += 1;
        } else {
          if (runLen >= 5) score += runLen - 2;
          runLen = 1;
        }
      }
      if (runLen >= 5) score += runLen - 2;
    }
    // 2x2 blocks
    for (let r = 0; r < size - 1; r += 1) {
      for (let c = 0; c < size - 1; c += 1) {
        const v = grid[r][c];
        if (v === grid[r][c + 1] && v === grid[r + 1][c] && v === grid[r + 1][c + 1]) {
          score += 3;
        }
      }
    }
    return score;
  };

  let bestMask = 0;
  let bestScore = Infinity;
  let bestGrid: boolean[][] = modules;

  for (let mask = 0; mask < 8; mask += 1) {
    const candidate = modules.map((row, r) =>
      row.map((val, c) => (!isFunc[r][c] && maskPredicate(mask, r, c) ? !val : val))
    );
    applyFormat(candidate, mask);
    const score = penaltyScore(candidate);
    if (score < bestScore) {
      bestScore = score;
      bestMask = mask;
      bestGrid = candidate;
    }
  }
  void bestMask;
  return bestGrid;
}

export function generateQrMatrix(text: string): boolean[][] {
  const bytes = new TextEncoder().encode(text);
  const spec = chooseVersion(bytes.length);
  const codewords = encodeCodewords(bytes, spec);
  return buildMatrix(spec, codewords);
}
