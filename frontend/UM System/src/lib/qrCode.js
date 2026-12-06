const SIZE = 33; // Version 4-L supports the 48 character tokens issued by SMIU.
const EXP = new Array(512); const LOG = new Array(256);
let x = 1;
for (let i = 0; i < 255; i += 1) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 0x100) x ^= 0x11d; }
for (let i = 255; i < 512; i += 1) EXP[i] = EXP[i - 255];
const gfMul = (a, b) => (!a || !b ? 0 : EXP[LOG[a] + LOG[b]]);
function generator(degree) { let poly = [1]; for (let i = 0; i < degree; i += 1) { const next = new Array(poly.length + 1).fill(0); poly.forEach((value, index) => { next[index] ^= value; next[index + 1] ^= gfMul(value, EXP[i]); }); poly = next; } return poly; }
function errorCorrection(data, degree = 20) { const gen = generator(degree); const rem = new Array(degree).fill(0); for (const byte of data) { const factor = byte ^ rem.shift(); rem.push(0); for (let i = 0; i < degree; i += 1) rem[i] ^= gfMul(gen[i + 1], factor); } return rem; }
const bitsOf = (value, length) => Array.from({ length }, (_, index) => (value >>> (length - index - 1)) & 1);
function makeCodewords(value) {
  const bytes = Array.from(new TextEncoder().encode(String(value)));
  if (bytes.length > 78) throw new Error("ID QR token is too long to encode.");
  const bits = [0,1,0,0, ...bitsOf(bytes.length, 8)]; bytes.forEach((byte) => bits.push(...bitsOf(byte, 8)));
  bits.push(...new Array(Math.min(4, 80 * 8 - bits.length)).fill(0)); while (bits.length % 8) bits.push(0);
  const data = []; for (let i = 0; i < bits.length; i += 8) data.push(bits.slice(i, i + 8).reduce((sum, bit) => (sum << 1) | bit, 0));
  let pad = 0; while (data.length < 80) data.push(pad++ % 2 ? 0x11 : 0xec);
  return [...data, ...errorCorrection(data)];
}
const blankMatrix = () => ({ modules: Array.from({ length: SIZE }, () => Array(SIZE).fill(false)), reserved: Array.from({ length: SIZE }, () => Array(SIZE).fill(false)) });
function set(matrix, row, col, dark, reserve = true) { if (row < 0 || col < 0 || row >= SIZE || col >= SIZE) return; matrix.modules[row][col] = Boolean(dark); if (reserve) matrix.reserved[row][col] = true; }
function finder(matrix, top, left) { for (let dy = -1; dy <= 7; dy += 1) for (let dx = -1; dx <= 7; dx += 1) { const row = top + dy; const col = left + dx; const inside = dy >= 0 && dy <= 6 && dx >= 0 && dx <= 6; const dark = inside && (dy === 0 || dy === 6 || dx === 0 || dx === 6 || (dy >= 2 && dy <= 4 && dx >= 2 && dx <= 4)); set(matrix, row, col, dark); } }
function alignment(matrix, centerRow, centerCol) { for (let dy = -2; dy <= 2; dy += 1) for (let dx = -2; dx <= 2; dx += 1) set(matrix, centerRow + dy, centerCol + dx, Math.max(Math.abs(dy), Math.abs(dx)) !== 1); }
function format(matrix, mask) { const value = (1 << 3) | mask; let rem = value << 10; for (let i = 14; i >= 10; i -= 1) if ((rem >>> i) & 1) rem ^= 0x537 << (i - 10); const bits = ((value << 10) | rem) ^ 0x5412;
  for (let i = 0; i <= 5; i += 1) set(matrix, 8, i, (bits >>> i) & 1); set(matrix, 8, 7, (bits >>> 6) & 1); set(matrix, 8, 8, (bits >>> 7) & 1); set(matrix, 7, 8, (bits >>> 8) & 1); for (let i = 9; i < 15; i += 1) set(matrix, 14 - i, 8, (bits >>> i) & 1);
  for (let i = 0; i < 8; i += 1) set(matrix, SIZE - 1 - i, 8, (bits >>> i) & 1); for (let i = 8; i < 15; i += 1) set(matrix, 8, SIZE - 15 + i, (bits >>> i) & 1); set(matrix, SIZE - 8, 8, true);
}
function baseMatrix() { const matrix = blankMatrix(); finder(matrix, 0, 0); finder(matrix, 0, SIZE - 7); finder(matrix, SIZE - 7, 0); for (let i = 8; i < SIZE - 8; i += 1) { set(matrix, 6, i, i % 2 === 0); set(matrix, i, 6, i % 2 === 0); } alignment(matrix, 26, 26); return matrix; }
const masks = [(r,c)=>(r+c)%2===0,(r)=>r%2===0,(_,c)=>c%3===0,(r,c)=>(r+c)%3===0,(r,c)=>(Math.floor(r/2)+Math.floor(c/3))%2===0,(r,c)=>((r*c)%2+(r*c)%3)===0,(r,c)=>(((r*c)%2+(r*c)%3)%2)===0,(r,c)=>(((r+c)%2+(r*c)%3)%2)===0];
function drawData(matrix, codewords, mask) { const bits = codewords.flatMap((byte) => bitsOf(byte, 8)); let bitIndex = 0; let upward = true; for (let col = SIZE - 1; col > 0; col -= 2) { if (col === 6) col -= 1; for (let offset = 0; offset < SIZE; offset += 1) { const row = upward ? SIZE - 1 - offset : offset; for (let side = 0; side < 2; side += 1) { const targetCol = col - side; if (matrix.reserved[row][targetCol]) continue; const bit = bits[bitIndex++] || 0; set(matrix, row, targetCol, bit ^ Number(masks[mask](row, targetCol)), false); } } upward = !upward; } }
function penalty(matrix) { const m = matrix.modules; let score = 0; const lines = [...m, ...m[0].map((_, col) => m.map((row) => row[col]))]; for (const line of lines) { let run = 1; for (let i = 1; i < line.length; i += 1) { if (line[i] === line[i - 1]) run += 1; else { if (run >= 5) score += 3 + run - 5; run = 1; } } if (run >= 5) score += 3 + run - 5; const str = line.map(Number).join(""); for (let i = 0; i <= str.length - 11; i += 1) if (str.slice(i, i + 11) === "00001011101" || str.slice(i, i + 11) === "10111010000") score += 40; }
  for (let r = 0; r < SIZE - 1; r += 1) for (let c = 0; c < SIZE - 1; c += 1) if (m[r][c] === m[r][c+1] && m[r][c] === m[r+1][c] && m[r][c] === m[r+1][c+1]) score += 3;
  const dark = m.flat().filter(Boolean).length; score += Math.floor(Math.abs((dark * 100 / (SIZE * SIZE) - 50) / 5)) * 10; return score;
}
export function qrMatrix(value) { const data = makeCodewords(value); let best = null; let bestScore = Infinity; for (let mask = 0; mask < 8; mask += 1) { const matrix = baseMatrix(); format(matrix, mask); drawData(matrix, data, mask); format(matrix, mask); const score = penalty(matrix); if (score < bestScore) { best = matrix.modules; bestScore = score; } } return best; }
