/* Herramientas de ZIP (se cargan solo cuando se usan): verificar, listar contenido y armar un ZIP. */
/* Verifica un ZIP SIN descomprimirlo: lee su índice y comprueba que traiga HTML (y cuenta CSS y JS). */
const ZIP_BAD = /\.(exe|bat|cmd|com|msi|scr|ps1|vbs|dll|jar|apk|lnk)$/i;
export async function inspectZip(file) {
  const fail = (why) => ({ ok: false, why });
  const tail = new Uint8Array(await file.slice(Math.max(0, file.size - 65557)).arrayBuffer()), dv = new DataView(tail.buffer);
  let p = tail.length - 22; while (p >= 0 && dv.getUint32(p, true) !== 0x06054B50) p--;
  if (p < 0) return fail("está dañado o incompleto");
  const total = dv.getUint16(p + 10, true), cdSize = dv.getUint32(p + 12, true), cdOff = dv.getUint32(p + 16, true);
  if (total === 0xFFFF || cdSize === 0xFFFFFFFF || cdOff === 0xFFFFFFFF) return fail("es ZIP64; crea un ZIP normal");
  if (!total || total > 3000 || cdOff + cdSize > file.size) return fail(total > 3000 ? "tiene demasiados archivos (máx. 3000)" : "está dañado");
  const cd = new Uint8Array(await file.slice(cdOff, cdOff + cdSize).arrayBuffer()), cv = new DataView(cd.buffer), dec = new TextDecoder("utf-8");
  let o = 0, html = 0, css = 0, js = 0, n = 0, bytes = 0, index = false;
  while (o + 46 <= cd.length && cv.getUint32(o, true) === 0x02014B50) {
    const flags = cv.getUint16(o + 8, true), usize = cv.getUint32(o + 24, true), nl = cv.getUint16(o + 28, true), el = cv.getUint16(o + 30, true), cl = cv.getUint16(o + 32, true);
    const name = dec.decode(cd.subarray(o + 46, o + 46 + nl)).replace(/\\/g, "/"); o += 46 + nl + el + cl;
    if (flags & 1) return fail("tiene contraseña y no se puede verificar");
    if (name.startsWith("/") || /(^|\/)\.\.(\/|$)/.test(name) || /^[A-Za-z]:/.test(name)) return fail("trae rutas no seguras");
    if (name.endsWith("/") || name.startsWith("__MACOSX/") || name.endsWith(".DS_Store")) continue;
    n++; bytes += usize;
    if (ZIP_BAD.test(name)) return fail("contiene un archivo ejecutable (" + name.split("/").pop() + ")");
    const e = name.includes(".") ? name.split(".").pop().toLowerCase() : "";
    if (e === "html" || e === "htm") { html++; if (/(^|\/)index\.html?$/i.test(name) && name.split("/").length <= 2) index = true; }
    else if (e === "css") css++; else if (e === "js" || e === "mjs") js++;
  }
  if (bytes > 300 * 1048576) return fail("pesa demasiado al descomprimirse (máx. 300 MB)");
  if (!html) return fail("no contiene ningún archivo HTML");
  return { ok: true, index, info: [html + " HTML", css && css + " CSS", js && js + " JS"].filter(Boolean).join(" · ") };
}

/* Lista el contenido de un ZIP leyendo solo su índice (no descomprime ni ejecuta nada) */
export async function zipEntries(blob) {
  const tail = new Uint8Array(await blob.slice(Math.max(0, blob.size - 65557)).arrayBuffer()), dv = new DataView(tail.buffer);
  let p = tail.length - 22; while (p >= 0 && dv.getUint32(p, true) !== 0x06054B50) p--;
  if (p < 0) return null;
  const cdSize = dv.getUint32(p + 12, true), cdOff = dv.getUint32(p + 16, true);
  if (cdSize === 0xFFFFFFFF || cdOff + cdSize > blob.size) return null;
  const cd = new Uint8Array(await blob.slice(cdOff, cdOff + cdSize).arrayBuffer()), cv = new DataView(cd.buffer), dec = new TextDecoder("utf-8"), out = [];
  let o = 0;
  while (o + 46 <= cd.length && cv.getUint32(o, true) === 0x02014B50 && out.length < 5000) {
    const size = cv.getUint32(o + 24, true), nl = cv.getUint16(o + 28, true), xl = cv.getUint16(o + 30, true), cl = cv.getUint16(o + 32, true);
    const name = dec.decode(cd.subarray(o + 46, o + 46 + nl)).replace(/\\/g, "/"); o += 46 + nl + xl + cl;
    if (!name.endsWith("/") && !name.startsWith("__MACOSX/") && !name.endsWith(".DS_Store")) out.push({ name, size });
  }
  return out;
}
export async function zipPreview(buf, { vmsg, fmtSize }) {
  const list = await zipEntries(new Blob([buf]));
  if (!list || !list.length) return vmsg("No se pudo leer el contenido de este ZIP.");
  const sortKey = (n) => { const p = n.split("/"); return p.map((seg, i) => (i === p.length - 1 ? "0" : "1") + seg.toLowerCase()); };   // en cada carpeta: primero archivos, luego subcarpetas
  list.sort((a, b) => { const x = sortKey(a.name), y = sortKey(b.name); for (let i = 0; i < Math.min(x.length, y.length); i++) if (x[i] !== y[i]) return x[i] < y[i] ? -1 : 1; return x.length - y.length; });
  const kindOf = (n) => { const e = (n.includes(".") ? n.split(".").pop() : "").toLowerCase(); return e === "htm" ? "html" : e === "mjs" ? "js" : e === "jpeg" ? "jpg" : e; };
  const cnt = { html: 0, css: 0, js: 0 }; let total = 0;
  list.forEach((f) => { const k = kindOf(f.name); if (k in cnt) cnt[k]++; total += f.size; });
  const wrap = document.createElement("div"), sum = document.createElement("div"); sum.className = "zsum";
  [list.length + " archivos", cnt.html && cnt.html + " HTML", cnt.css && cnt.css + " CSS", cnt.js && cnt.js + " JS", fmtSize(total) + " al abrirlo"].filter(Boolean).forEach((t) => { const c = document.createElement("span"); c.textContent = t; sum.append(c); });
  const ul = document.createElement("div"); ul.className = "zlist"; const shown = new Set();
  const row = (name, size, depth, k) => {
    const r = document.createElement("div"); r.className = "zrow"; r.dataset.k = k; r.style.setProperty("--d", depth);
    const i = document.createElement("span"); i.className = "zi"; const n = document.createElement("span"); n.className = "zn"; n.textContent = name;
    const z = document.createElement("span"); z.className = "zs"; z.textContent = size; r.append(i, n, z); return r;
  };
  list.slice(0, 400).forEach((f) => {
    const parts = f.name.split("/"), file = parts.pop();
    parts.forEach((seg, i) => { const path = parts.slice(0, i + 1).join("/"); if (!shown.has(path)) { shown.add(path); ul.append(row(seg + "/", "", i, "dir")); } });
    ul.append(row(file, fmtSize(f.size), parts.length, kindOf(f.name)));
  });
  if (list.length > 400) ul.append(vmsg("… y " + (list.length - 400) + " archivos más"));
  const note = vmsg("Solo se muestra la lista de archivos; nada se abre ni se ejecuta."); note.classList.add("znote");
  wrap.append(sum, ul, note); return wrap;
}

/* --- ZIP "guardado" (sin compresión) construido en tu teléfono --- */
const CRC_T = (() => { const t = new Uint32Array(256); for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[i] = c >>> 0; } return t; })();
const crc32 = (u8) => { let c = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) c = CRC_T[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
export function buildZip(files) {
  const enc = new TextEncoder(), parts = [], central = [], now = new Date();
  const dosT = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1), dosD = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  let off = 0;
  for (const f of files) {
    const nm = enc.encode(f.name), crc = crc32(f.data), sz = f.data.length;
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034B50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(10, dosT, true); lh.setUint16(12, dosD, true);
    lh.setUint32(14, crc, true); lh.setUint32(18, sz, true); lh.setUint32(22, sz, true); lh.setUint16(26, nm.length, true);
    parts.push(new Uint8Array(lh.buffer), nm, f.data);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014B50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(12, dosT, true); ch.setUint16(14, dosD, true);
    ch.setUint32(16, crc, true); ch.setUint32(20, sz, true); ch.setUint32(24, sz, true); ch.setUint16(28, nm.length, true); ch.setUint32(42, off, true);
    central.push(new Uint8Array(ch.buffer), nm); off += 30 + nm.length + sz;
  }
  const cdSize = central.reduce((a, p) => a + p.length, 0), e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054B50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, cdSize, true); e.setUint32(16, off, true);
  return new Blob([...parts, ...central, new Uint8Array(e.buffer)], { type: "application/zip" });
}

