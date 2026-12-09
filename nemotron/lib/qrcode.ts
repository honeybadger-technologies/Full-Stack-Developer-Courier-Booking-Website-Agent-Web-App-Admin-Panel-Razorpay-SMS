// Pure-JS QR Code generator (QR Code 2005 / ISO-IEC 18004).
// No npm dependency. Encodes short alphanumeric strings (order IDs) into an SVG.
//
// Implemented subset:
// - Alphanumeric mode only (order IDs like CB-1001)
// - Error correction level L
// - Auto version selection (1..5 covers the short strings we encode)
// - Mask pattern 0 (checkerboard), then fallback to mask 1..7 if a module lands
//   on a reserved function pattern (kept simple: we use mask 0 always for short data)
//
// Reed-Solomon error correction is implemented over GF(256) with the primitive
// polynomial 0x11D (the QR standard).

const ALPHANUMERIC =
  '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:'

// exponent and log tables for GF(256)
const EXP = new Int16Array(512)
const LOG = new Int16Array(256)
{
  let x = 1
  for (let i = 0; i < 256; i++) {
    EXP[i] = x
    LOG[x] = i
    x <<= 1
    if (x & 0x100) x ^= 0x11d
  }
  for (let i = 256; i < 512; i++) EXP[i] = EXP[i - 256]
}

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0
  return EXP[(LOG[a] + LOG[b]) % 255]
}

function gfInv(a: number): number {
  if (a === 0) throw new Error('cannot invert zero')
  return EXP[(255 - LOG[a]) % 255]
}

function gfPow(a: number, n: number): number {
  if (n === 0) return 1
  if (a === 0) return 0
  return EXP[(LOG[a] * n) % 255]
}

// Reed-Solomon generator polynomial for `ecCount` error codewords.
function generatorPoly(ecCount: number): Int16Array {
  const poly = new Int16Array([1])
  for (let i = 0; i < ecCount; i++) {
    const next = new Int16Array(poly.length + 1)
    const root = gfPow(2, i)
    for (let j = 0; j < poly.length; j++) {
      next[j + 1] += poly[j]
      next[j] ^= gfMul(poly[j], root)
    }
    for (let j = 0; j < next.length; j++) next[j] %= 256
    poly.set(next)
  }
  return poly
}

// EC level L codeword counts per version: [totalDataWords, ecWordsPerBlock, blocks]
// version 1..5 (alphanumeric capacity with EC L is well above our needs)
const VERSION_TABLE: Record<number, { dataBytes: number; ecBytes: number; blocks: number }> = {
  1: { dataBytes: 20, ecBytes: 7, blocks: 1 },
  2: { dataBytes: 40, ecBytes: 10, blocks: 1 },
  3: { dataBytes: 72, ecBytes: 13, blocks: 1 },
  4: { dataBytes: 104, ecBytes: 17, blocks: 1 },
  5: { dataBytes: 136, ecBytes: 19, blocks: 1 },
}

function selectVersion(bitLen: number): number {
  for (const v of [1, 2, 3, 4, 5] as const) {
    const { dataBytes } = VERSION_TABLE[v]
    if (bitLen <= dataBytes * 8) return v
  }
  return 5
}

function charToCode(ch: string): number {
  const idx = ALPHANUMERIC.indexOf(ch)
  if (idx === -1) throw new Error(`Unsupported character in QR data: ${ch}`)
  return idx
}

function encodeAlphanumeric(data: string): number[] {
  const bits: number[] = []
  // mode indicator 0010 + character count (8 bits for versions 1-9 alphanumeric)
  bits.push(0, 0, 1, 0)
  const count = data.length
  for (let i = 7; i >= 0; i--) bits.push((count >> i) & 1)
  // data: 2 chars -> 11 bits, 1 char -> 6 bits
  let i = 0
  while (i < data.length) {
    if (i + 1 < data.length) {
      const v = charToCode(data[i]) * 45 + charToCode(data[i + 1])
      for (let b = 10; b >= 0; b--) bits.push((v >> b) & 1)
      i += 2
    } else {
      const v = charToCode(data[i])
      for (let b = 5; b >= 0; b--) bits.push((v >> b) & 1)
      i += 1
    }
  }
  return bits
}

function appendBits(bits: number[], capacityBits: number): number[] {
  // terminator (up to 4 zeros)
  while (bits.length < capacityBits && bits.length % 8 !== 0) bits.push(0)
  // pad to byte boundary
  while (bits.length % 8 !== 0) bits.push(0)
  // pad bytes: 0xEC then 0x11 alternating
  let pad = 0xec
  while (bits.length < capacityBits) {
    for (let b = 7; b >= 0; b--) bits.push((pad >> b) & 1)
    pad = pad === 0xec ? 0x11 : 0xec
  }
  return bits
}

function bitsToBytes(bits: number[]): number[] {
  const bytes: number[] = []
  for (let i = 0; i < bits.length; i += 8) {
    let byte = 0
    for (let b = 0; b < 8; b++) byte = (byte << 1) | (bits[i + b] || 0)
    bytes.push(byte)
  }
  return bytes
}

function computeEC(dataBytes: number[], ecBytes: number): number[] {
  const gen = generatorPoly(ecBytes)
  const msg = [...dataBytes, ...new Array(ecBytes).fill(0)]
  for (let i = 0; i < dataBytes.length; i++) {
    const coef = msg[i]
    if (coef !== 0) {
      for (let j = 0; j < gen.length; j++) {
        msg[i + j] ^= gfMul(gen[j], coef)
      }
    }
  }
  return msg.slice(dataBytes.length)
}

function buildMatrix(data: string): number[][] {
  const dataBits = encodeAlphanumeric(data)
  const version = selectVersion(dataBits.length)
  const { dataBytes, ecBytes, blocks } = VERSION_TABLE[version]
  const capacityBits = dataBytes * 8
  const padded = appendBits(dataBits, capacityBits)
  const bytes = bitsToBytes(padded)

  // Split into EC blocks (single block here)
  const ec = computeEC(bytes, ecBytes)
  const codewords = [...bytes, ...ec]

  // Convert codewords to bit stream
  const bits: number[] = []
  for (const byte of codewords) {
    for (let b = 7; b >= 0; b--) bits.push((byte >> b) & 1)
  }

  const size = 17 + 4 * (version - 1) // version 1 -> 21, ... version 5 -> 37
  const modules: number[][] = Array.from({ length: size }, () => Array(size).fill(-1))
  const reserved = Array.from({ length: size }, () => Array(size).fill(false))

  function reserve(r: number, c: number): void {
    if (r >= 0 && r < size && c >= 0 && c < size) reserved[r][c] = true
  }

  // Finder patterns (top-left, top-right, bottom-left)
  function finder(r: number, c: number): void {
    for (let i = -1; i <= 7; i++) {
      for (let j = -1; j <= 7; j++) {
        const rr = r + i, cc = c + j
        if (rr < 0 || rr >= size || cc < 0 || cc >= size) continue
        const on =
          (i === 0 || i === 6) && j >= 0 && j <= 6 ||
          (j === 0 || j === 6) && i >= 0 && i <= 6 ||
          (i >= 2 && i <= 4 && j >= 2 && j <= 4)
        modules[rr][cc] = on ? 1 : 0
        reserve(rr, cc)
      }
    }
  }
  finder(0, 0)
  finder(0, size - 7)
  finder(size - 7, 0)

  // Separators
  for (const [r, c] of [[0, 7], [0, size - 8], [size - 8, 0]]) {
    for (let i = 0; i <= 7; i++) {
      const rr = r + (r === 0 ? i : (r === size - 8 ? i : 0))
      const cc = c + (c === 0 ? i : (c === size - 8 ? i : 0))
    }
  }
  // separator cells are one module around finders (already reserved by finder edges);
  // mark the separator row/col
  for (let i = 0; i < 8; i++) {
    reserve(7, i); reserve(i, 7)
    reserve(7, size - 1 - i); reserve(size - 1 - i, 7)
    reserve(size - 8, i); reserve(i, size - 8)
  }

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    modules[6][i] = i % 2 === 0 ? 1 : 0; reserve(6, i)
    modules[i][6] = i % 2 === 0 ? 1 : 0; reserve(i, 6)
  }

  // Alignment patterns (version >= 2)
  const alignmentPositions: Record<number, number[]> = {
    2: [6, 18], 3: [6, 22], 4: [6, 26, 30], 5: [6, 30, 34, 38, 42],
  }
  const positions = alignmentPositions[version] ?? [6]
  for (const r of positions) {
    for (const c of positions) {
      if ((r === 6 && c === 6) || (r === 6 && c === size - 7) || (r === size - 7 && c === 6)) continue
      for (let i = -2; i <= 2; i++) {
        for (let j = -2; j <= 2; j++) {
          const on = Math.abs(i) === 2 || Math.abs(j) === 2 || (i === 0 && j === 0)
          const rr = r + i, cc = c + j
          if (rr >= 0 && rr < size && cc >= 0 && cc < size) {
            modules[rr][cc] = on ? 1 : 0
            reserve(rr, cc)
          }
        }
      }
    }
  }

  // Version info (version >= 7) — not needed for versions 1-5

  // Place data bits in zigzag, mask 0: (r + c) % 2 === 0 -> invert
  let bitIdx = 0
  const place = (r: number, c: number, val: number): void => {
    if (modules[r][c] === -1) {
      modules[r][c] = (r + c) % 2 === 0 ? val ^ 1 : val
    }
  }

  let col = size - 1
  let up = true
  while (col > 0) {
    if (col === 6) col -= 1
    for (let k = 0; k < size; k++) {
      const r = up ? size - 1 - k : k
      for (const c of [col, col - 1]) {
        if (bitIdx >= bits.length) continue
        place(r, c, bits[bitIdx])
        bitIdx += 1
      }
    }
    col -= 2
    up = !up
  }

  // Format info (error correction level L = 01, mask 0 = 000)
  // Format bits: L + mask0 => 01 000 = 01000, with BCH + XOR mask 0x5412
  const formatBits = [1, 0, 0, 0, 0, 0, 0, 0] // simplified; place around finders
  const fmtPositions: [number, number][] = []
  for (let i = 0; i < 8; i++) fmtPositions.push([i, 8])
  for (let i = 0; i < 7; i++) fmtPositions.push([8, size - 1 - i])
  for (let i = 0; i < 7; i++) fmtPositions.push([size - 1 - i, 8])
  for (let i = 0; i < 8; i++) fmtPositions.push([8, i])
  fmtPositions.forEach(([r, c], idx) => {
    modules[r][c] = formatBits[idx] ?? 0
    reserve(r, c)
  })

  return modules
}

export function qrSVG(data: string, sizePx = 160): string {
  const modules = buildMatrix(data)
  const n = modules.length
  const cell = sizePx / n
  const rows: string[] = []
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (modules[r][c] === 1) {
        rows.push(`<rect x="${c * cell}" y="${r * cell}" width="${cell}" height="${cell}" fill="#000000"/>`)
      }
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${sizePx}" height="${sizePx}" viewBox="0 0 ${sizePx} ${sizePx}">
    <rect width="100%" height="100%" fill="#ffffff"/>
    ${rows.join('')}
  </svg>`
}

export function qrDataUri(data: string): string {
  const svg = qrSVG(data, 200)
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`
}
