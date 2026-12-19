/* Generador de códigos QR 100 % local (sin servidores ni librerías). Texto en modo byte, versiones 1–10, corrección L o M. */
const ECC = {
  L: { f: 1, e: [7, 10, 15, 20, 26, 18, 20, 24, 30, 18], b: [1, 1, 1, 1, 1, 2, 2, 2, 2, 4] },
  M: { f: 0, e: [10, 16, 26, 18, 24, 16, 18, 22, 22, 26], b: [1, 1, 1, 2, 2, 4, 4, 4, 5, 5] }
};
const rawModules = (v) => { let r = (16 * v + 128) * v + 64; if (v >= 2) { const n = Math.floor(v / 7) + 2; r -= (25 * n - 10) * n - 55; if (v >= 7) r -= 36; } return r; };
const rsMul = (x, y) => { let z = 0; for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11D); z ^= ((y >>> i) & 1) * x; } return z; };
function rsDivisor(deg) {
  const r = new Array(deg).fill(0); r[deg - 1] = 1; let root = 1;
  for (let i = 0; i < deg; i++) { for (let j = 0; j < r.length; j++) { r[j] = rsMul(r[j], root); if (j + 1 < r.length) r[j] ^= r[j + 1]; } root = rsMul(root, 2); }
  return r;
}
function rsRemainder(data, div) {
  const r = new Array(div.length).fill(0);
  for (const b of data) { const f = b ^ r.shift(); r.push(0); div.forEach((c, i) => { r[i] ^= rsMul(c, f); }); }
  return r;
}
const bit = (x, i) => ((x >>> i) & 1) !== 0;

export function makeQR(text, level = "M") {
  const bytes = [...new TextEncoder().encode(String(text))];
  let lv = ECC[level] || ECC.M, ver = 0, dataCw = 0;
  const fit = (L) => { for (let v = 1; v <= 10; v++) { const total = Math.floor(rawModules(v) / 8), dc = total - L.e[v - 1] * L.b[v - 1]; if (4 + (v < 10 ? 8 : 16) + bytes.length * 8 <= dc * 8) return [v, dc]; } return null; };
  let f = fit(lv) || fit(ECC.L);
  if (!f) throw new Error("Texto demasiado largo para el QR");
  if (!fit(lv)) lv = ECC.L;
  [ver, dataCw] = f;

  // 1) bits de datos
  const bits = []; const push = (val, len) => { for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
  push(4, 4); push(bytes.length, ver < 10 ? 8 : 16); bytes.forEach((b) => push(b, 8));
  const cap = dataCw * 8; push(0, Math.min(4, cap - bits.length)); while (bits.length % 8) bits.push(0);
  const data = []; for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(""), 2));
  for (let pad = 0xEC; data.length < dataCw; pad ^= 0xEC ^ 0x11) data.push(pad);

  // 2) corrección de errores e intercalado
  const nb = lv.b[ver - 1], ecl = lv.e[ver - 1], raw = Math.floor(rawModules(ver) / 8), nShort = nb - (raw % nb), shortLen = Math.floor(raw / nb);
  const blocks = [], div = rsDivisor(ecl); let k = 0;
  for (let i = 0; i < nb; i++) {
    const dat = data.slice(k, k + shortLen - ecl + (i < nShort ? 0 : 1)); k += dat.length;
    const ecc = rsRemainder(dat, div); if (i < nShort) dat.push(0); blocks.push(dat.concat(ecc));
  }
  const all = [];
  for (let i = 0; i < blocks[0].length; i++) blocks.forEach((blk, j) => { if (i !== shortLen - ecl || j >= nShort) all.push(blk[i]); });

  // 3) matriz
  const size = ver * 4 + 17, m = Array.from({ length: size }, () => new Array(size).fill(false)), fn = Array.from({ length: size }, () => new Array(size).fill(false));
  const setFn = (x, y, dark) => { m[y][x] = dark; fn[y][x] = true; };
  for (let i = 0; i < size; i++) { setFn(6, i, i % 2 === 0); setFn(i, 6, i % 2 === 0); }
  const finder = (cx, cy) => { for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const d = Math.max(Math.abs(dx), Math.abs(dy)), x = cx + dx, y = cy + dy; if (x >= 0 && x < size && y >= 0 && y < size) setFn(x, y, d !== 2 && d !== 4); } };
  finder(3, 3); finder(size - 4, 3); finder(3, size - 4);
  const ap = (() => { if (ver === 1) return []; const n = Math.floor(ver / 7) + 2, step = Math.ceil((ver * 4 + 4) / (n * 2 - 2)) * 2, r = [6]; for (let p = size - 7; r.length < n; p -= step) r.splice(1, 0, p); return r; })();
  ap.forEach((cy, i) => ap.forEach((cx, j) => {
    if ((i === 0 && j === 0) || (i === 0 && j === ap.length - 1) || (i === ap.length - 1 && j === 0)) return;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) setFn(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
  }));
  const drawFormat = (mask) => {
    const d = (lv.f << 3) | mask; let rem = d; for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    const bs = ((d << 10) | rem) ^ 0x5412;
    for (let i = 0; i <= 5; i++) setFn(8, i, bit(bs, i)); setFn(8, 7, bit(bs, 6)); setFn(8, 8, bit(bs, 7)); setFn(7, 8, bit(bs, 8));
    for (let i = 9; i < 15; i++) setFn(14 - i, 8, bit(bs, i));
    for (let i = 0; i < 8; i++) setFn(size - 1 - i, 8, bit(bs, i)); for (let i = 8; i < 15; i++) setFn(8, size - 15 + i, bit(bs, i));
    setFn(8, size - 8, true);
  };
  drawFormat(0);
  if (ver >= 7) {
    let rem = ver; for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1F25);
    const bs = (ver << 12) | rem;
    for (let i = 0; i < 18; i++) { const c = bit(bs, i), a = size - 11 + (i % 3), b = Math.floor(i / 3); setFn(a, b, c); setFn(b, a, c); }
  }
  // colocar datos en zigzag
  let n = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert++) for (let j = 0; j < 2; j++) {
      const x = right - j, up = ((right + 1) & 2) === 0, y = up ? size - 1 - vert : vert;
      if (!fn[y][x] && n < all.length * 8) { m[y][x] = bit(all[n >>> 3], 7 - (n & 7)); n++; }
    }
  }
  // 4) máscara con menor penalización
  const apply = (mask) => { for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let inv; switch (mask) {
      case 0: inv = (x + y) % 2 === 0; break; case 1: inv = y % 2 === 0; break; case 2: inv = x % 3 === 0; break; case 3: inv = (x + y) % 3 === 0; break;
      case 4: inv = (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0; break; case 5: inv = ((x * y) % 2) + ((x * y) % 3) === 0; break;
      case 6: inv = (((x * y) % 2) + ((x * y) % 3)) % 2 === 0; break; default: inv = (((x + y) % 2) + ((x * y) % 3)) % 2 === 0;
    }
    if (!fn[y][x] && inv) m[y][x] = !m[y][x];
  } };
  const penalty = () => {
    let p = 0, dark = 0;
    const line = (get) => { for (let a = 0; a < size; a++) {
      let run = 1, s = "";
      for (let b = 0; b < size; b++) { const c = get(a, b); s += c ? "1" : "0"; if (b > 0 && c === get(a, b - 1)) { run++; if (run === 5) p += 3; else if (run > 5) p++; } else run = 1; }
      for (const pat of ["10111010000", "00001011101"]) { let i = -1; while ((i = s.indexOf(pat, i + 1)) !== -1) p += 40; }
    } };
    line((y, x) => m[y][x]); line((x, y) => m[y][x]);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { if (m[y][x]) dark++; if (x < size - 1 && y < size - 1 && m[y][x] === m[y][x + 1] && m[y][x] === m[y + 1][x] && m[y][x] === m[y + 1][x + 1]) p += 3; }
    const tot = size * size; p += (Math.ceil(Math.abs(dark * 20 - tot * 10) / tot) - 1) * 10; return p;
  };
  let best = 0, bestP = Infinity;
  for (let mask = 0; mask < 8; mask++) { apply(mask); drawFormat(mask); const p = penalty(); if (p < bestP) { bestP = p; best = mask; } apply(mask); }
  apply(best); drawFormat(best);
  return { size, version: ver, mask: best, get: (x, y) => m[y][x] };
}

/* Dibuja el QR como un solo trazo SVG (con margen blanco de 4 módulos) */
export function qrPath(qr, border = 4) {
  let d = "";
  for (let y = 0; y < qr.size; y++) { let x = 0; while (x < qr.size) { if (!qr.get(x, y)) { x++; continue; } let w = 1; while (x + w < qr.size && qr.get(x + w, y)) w++; d += `M${x + border} ${y + border}h${w}v1h-${w}z`; x += w; } }
  return d;
}
