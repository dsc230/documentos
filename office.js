/* VISTA PREVIA de Word, Excel y PowerPoint: lee el .zip del archivo y muestra solo su TEXTO (nunca HTML).
   Módulo independiente: no usa nada del resto del sitio. */
async function zipRead(buf, want, maxBytes = 8e6) {       // lector mínimo de .zip (los .docx/.xlsx/.pptx son zips)
  const v = new DataView(buf), u8 = new Uint8Array(buf); let eocd = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 66000); i--) if (v.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error("zip");
  const n = Math.min(v.getUint16(eocd + 10, true), 4000); let p = v.getUint32(eocd + 16, true); const out = {};
  for (let k = 0; k < n; k++) {
    if (v.getUint32(p, true) !== 0x02014b50) break;
    const method = v.getUint16(p + 10, true), csize = v.getUint32(p + 20, true), usize = v.getUint32(p + 24, true);
    const nl = v.getUint16(p + 28, true), el = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), lo = v.getUint32(p + 42, true);
    const name = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nl)); p += 46 + nl + el + cl;
    if (!want(name) || usize > maxBytes) continue;
    const start = lo + 30 + v.getUint16(lo + 26, true) + v.getUint16(lo + 28, true), raw = u8.subarray(start, start + csize);
    out[name] = new TextDecoder().decode(method === 0 ? raw : new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer()));
  }
  return out;
}
const xmlDoc = (s) => new DOMParser().parseFromString(s, "application/xml");
const paras = (doc, p, t) => [...doc.getElementsByTagNameNS("*", p)].map((el) => [...el.getElementsByTagNameNS("*", t)].map((x) => x.textContent).join("")).filter((s) => s.trim());
const colIdx = (ref) => { let n = 0; for (const ch of ref.replace(/\d/g, "")) n = n * 26 + ch.charCodeAt(0) - 64; return Math.max(0, n - 1); };
export async function officePreview(ext, buf) {
  const box = document.createElement("div"); box.className = "vdoc";
  const add = (tag, text) => { const el = document.createElement(tag); el.textContent = text; box.append(el); };
  if (ext === "docx") {
    const z = await zipRead(buf, (n) => n === "word/document.xml");
    paras(xmlDoc(z["word/document.xml"] || "<x/>"), "p", "t").slice(0, 500).forEach((t) => add("p", t));
  } else if (ext === "pptx") {
    const z = await zipRead(buf, (n) => /^ppt\/slides\/slide\d+\.xml$/.test(n));
    Object.keys(z).sort((a, b) => a.match(/slide(\d+)/)[1] - b.match(/slide(\d+)/)[1]).slice(0, 60).forEach((name) => {
      add("h4", "Diapositiva " + name.match(/slide(\d+)/)[1]); paras(xmlDoc(z[name]), "p", "t").forEach((t) => add("p", t));
    });
  } else {
    const z = await zipRead(buf, (n) => n === "xl/sharedStrings.xml" || n === "xl/worksheets/sheet1.xml");
    const ss = [...xmlDoc(z["xl/sharedStrings.xml"] || "<x/>").getElementsByTagNameNS("*", "si")].map((si) => [...si.getElementsByTagNameNS("*", "t")].map((x) => x.textContent).join(""));
    const rows = [...xmlDoc(z["xl/worksheets/sheet1.xml"] || "<x/>").getElementsByTagNameNS("*", "row")].slice(0, 40), table = document.createElement("table");
    for (const r of rows) {
      const cells = [];
      for (const c of r.getElementsByTagNameNS("*", "c")) {
        const v = c.getElementsByTagNameNS("*", "v")[0], is = c.getElementsByTagNameNS("*", "t")[0];
        cells[colIdx(c.getAttribute("r") || "A1")] = c.getAttribute("t") === "s" && v ? (ss[+v.textContent] ?? "") : v ? v.textContent : is ? is.textContent : "";
      }
      const tr = table.insertRow(); for (let i = 0; i < Math.min(Math.max(cells.length, 1), 12); i++) tr.insertCell().textContent = cells[i] ?? "";
    }
    if (rows.length) { const w = document.createElement("div"); w.className = "vscroll"; w.append(table); box.append(w); add("p", "Se muestran las primeras filas de la primera hoja."); }
  }
  return box.childNodes.length ? box : null;
}
