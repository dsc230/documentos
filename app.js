import { b64, unb64, deriveKey, encryptFile } from "./crypto.js?v=33";
import { CONFIG } from "./config.js?v=33";
import { startBg } from "./fx.js?v=33";
import { officePreview } from "./office.js?v=33";
/* =====================================================================
   BIBLIOTECA DE DOCUMENTOS — Vanilla JS, sin servidor propio
   Los archivos se guardan en tu repositorio público de GitHub
   (carpeta files/) y la lista en data/documents.json.
   ===================================================================== */

/* Tus datos (usuario, repositorio, contacto, estadísticas) están en config.js: edita ese archivo, no este. */

const MANIFEST = "data/documents.json";
const OKEXT = ["docx", "doc", "xlsx", "xls", "pptx", "ppt", "mp3", "jpg", "jpeg", "png", "mp4", "zip"];   // SVG NO se permite a propósito (puede llevar scripts)            // lista blanca de formatos
/* SEGURIDAD: cada documento leído del repositorio se valida; lo que no cumpla se descarta.
   Así un archivo data/documents.json alterado no puede inyectar HTML ni apuntar a rutas ajenas. */
const norm = (s) => String(s).normalize("NFD").replace(/[\u0300-\u036F]/g, "").toLowerCase();       // "presentacion" encuentra "Presentación"
const reduce = matchMedia("(prefers-reduced-motion:reduce)").matches;
const cleanText = (s, max) => String(s ?? "").normalize("NFC")
  .replace(/[\u0000-\u0008\u000B-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g, "")   // control, invisibles y cambios de dirección
  .replace(/[\u0300-\u036F\u1AB0-\u1AFF\u1DC0-\u1DFF\u20D0-\u20FF\uFE20-\uFE2F]/g, "").slice(0, max);          // marcas sueltas apiladas (texto "zalgo"); las tildes normales (á, ñ) ya vienen unidas tras NFC
const validLock = (l) => l && typeof l === "object" && /^[A-Za-z0-9+/]{22}==$/.test(l.s) && /^[A-Za-z0-9+/]{16}$/.test(l.i) && /^[A-Za-z0-9+/]{16}$/.test(l.ci)
  && /^[A-Za-z0-9+/]{22,40}={0,2}$/.test(l.c) && Number.isInteger(l.n) && l.n >= 1e5 && l.n <= 1e6 ? { s: l.s, i: l.i, n: l.n, c: l.c, ci: l.ci } : null;
const isoOrNull = (v) => { if (!v) return null; const t = new Date(v); return isNaN(t) ? null : t.toISOString(); };
function safeDoc(d) {
  if (!d || typeof d !== "object") return null;
  const id = String(d.id ?? ""), e = String(d.ext ?? "").toLowerCase(), path = String(d.path ?? "");
  if (!/^[\w-]{1,64}$/.test(id) || !OKEXT.includes(e) || !/^files\/[\w.\-]{1,200}$/.test(path) || path.includes("..")) return null;
  const when = new Date(d.updatedAt);
  return { id, ext: e, type: TYPES[e].key, path, title: cleanText(d.title, 90), description: cleanText(d.description, 300),
    fileName: cleanText(d.fileName ?? path.split("/").pop(), 120).replace(/[\/\\]/g, "_"), lock: validLock(d.lock), category: cleanText(d.category ?? "", 24), zipInfo: e === "zip" ? cleanText(d.zipInfo ?? "", 60) : "", featured: d.featured === true, size: Math.max(0, Number(d.size) || 0), updatedAt: isNaN(when) ? new Date().toISOString() : when.toISOString(), publishAt: isoOrNull(d.publishAt), expiresAt: isoOrNull(d.expiresAt) };
}
const API = `https://api.github.com/repos/${CONFIG.owner}/${CONFIG.repo}/contents/`;
const RAW = `https://raw.githubusercontent.com/${CONFIG.owner}/${CONFIG.repo}/${CONFIG.branch}/`;

const TYPES = {
  docx: { key: "word",  label: "Word",       letter: "W" },
  xlsx: { key: "excel", label: "Excel",      letter: "X" },
  pptx: { key: "ppt",   label: "PowerPoint", letter: "P" },
  doc:  { key: "word",  label: "Word",       letter: "W" },   // formato antiguo
  xls:  { key: "excel", label: "Excel",      letter: "X" },   // formato antiguo
  ppt:  { key: "ppt",   label: "PowerPoint", letter: "P" },   // formato antiguo
  mp3:  { key: "audio", label: "Audio",      icon: "note" },
  jpg:  { key: "img",   label: "Imagen",     icon: "pic" },
  jpeg: { key: "img",   label: "Imagen",     icon: "pic" },
  png:  { key: "img",   label: "Imagen",     icon: "pic" },
  mp4:  { key: "video", label: "Video",      icon: "play" },
  zip:  { key: "web",   label: "Web ZIP",    icon: "code" }   // sitio web comprimido: HTML + CSS + JS
};

/* ---------- Utilidades ---------- */
const $ = (id) => document.getElementById(id);
const ext = (n) => n.split(".").pop().toLowerCase();
const esc = (s = "") => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmtSize = (b) => b < 1048576 ? Math.max(1, Math.round(b / 1024)) + " KB" : b < 1073741824 ? (b / 1048576).toFixed(1) + " MB" : (b / 1073741824).toFixed(2) + " GB";
const fmtDate = (d) => d.toLocaleDateString("es", { day: "numeric", month: "short", year: "numeric" });
const configured = !CONFIG.owner.startsWith("TU_");
let toastTimer;
function toast(msg, action) {
  const t = $("toast"), ms = action ? 9000 : 3600;
  const kind = /no se pudo|error|falló|supera|demasiado|no coinciden|no parece|ya no coincide|rechazad/i.test(msg) ? "err"
    : /sin conexión|elige|escribe|no hay|no falta|ya existe|primero|revisa|mínimo|falta|permiso/i.test(msg) ? "warn"
    : /verificad|publicad|guardad|descargad|restaurad|copiad|activad|recuperad|borrad|actualizad|eliminad|hola|listo|cancelad/i.test(msg) ? "ok" : "info";
  t.dataset.kind = kind;
  const ic = document.createElement("span"); ic.className = "ti"; ic.setAttribute("aria-hidden", "true");
  const tx = document.createElement("span"); tx.className = "tm"; tx.textContent = msg;
  const bar = document.createElement("span"); bar.className = "tp";
  t.replaceChildren(ic, tx);
  if (action) {
    const b = document.createElement("button"); b.type = "button"; b.className = "toast-act"; b.textContent = action.label;
    b.onclick = (e) => { e.stopPropagation(); t.classList.remove("show"); action.fn(); }; t.append(b);
  }
  t.append(bar); t.style.setProperty("--dur", ms + "ms");
  t.classList.add("show");
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("show"), ms);
}
$("toast").addEventListener("click", () => $("toast").classList.remove("show"));   // toca la notificación para cerrarla
const toB64 = (str) => { const u = new TextEncoder().encode(str); let s = ""; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return btoa(s); };   // por bloques: con muchos documentos no se desborda
const fromB64 = (b64) => new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\n/g, "")), (c) => c.charCodeAt(0)));
const fileToB64 = (file) => new Promise((ok, no) => {
  const r = new FileReader(); r.onload = () => ok(r.result.split(",")[1]); r.onerror = no; r.readAsDataURL(file);
});

/* ---------- Programación: "visible desde" y "eliminar el" ---------- */
const isExpired = (d, grace = 0) => !!d.expiresAt && Date.parse(d.expiresAt) + grace <= Date.now();
const isScheduled = (d) => !!d.publishAt && Date.parse(d.publishAt) > Date.now();
const visible = (d) => isAdmin || (!isExpired(d) && !isScheduled(d));       // el público solo ve lo vigente; tú ves todo
const fmtLeft = (ms) => ms < 36e5 ? Math.max(1, Math.ceil(ms / 6e4)) + " min" : ms < 1728e5 ? Math.floor(ms / 36e5) + " h " + Math.floor(ms / 6e4) % 60 + " min" : Math.floor(ms / 864e5) + " días";
const fmtDT = (iso) => new Date(iso).toLocaleString("es", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
function schedChips(d) {
  let s = "";
  if (isScheduled(d)) s += `<span class="sch">Aparece el ${esc(fmtDT(d.publishAt))}</span>`;
  if (d.expiresAt) s += isExpired(d) ? '<span class="sch bad">Vencido</span>' : `<span class="sch" data-exp="${esc(d.expiresAt)}">Se elimina en ${fmtLeft(Date.parse(d.expiresAt) - Date.now())}</span>`;
  return s;
}

/* ---------- Estado ---------- */
let docs = [], filter = "all", term = "", editing = null, picked = null, pickedZip = "", enter = true, freshId = null;
try { localStorage.removeItem("gh_token"); localStorage.removeItem("vault_v1"); } catch {}      // limpieza: borra copias antiguas del token que versiones anteriores guardaban en este navegador
let token = ""; try { token = sessionStorage.getItem("gh_token") || ""; } catch {}
const hadSession = !!token;                  // si ya había sesión de administrador al abrir, esa visita no se cuenta   // tu "llave": solo dura mientras la pestaña esté abierta
var idleT;
let isAdmin = false, lastSig = "", sortBy = "new", catFilter = "";
const SORTS = { new: (a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt), az: (a, b) => a.title.localeCompare(b.title, "es", { sensitivity: "base" }),
  big: (a, b) => b.size - a.size, soon: (a, b) => (a.expiresAt ? Date.parse(a.expiresAt) : Infinity) - (b.expiresAt ? Date.parse(b.expiresAt) : Infinity) };

/* ---------- API de GitHub ---------- */
async function gh(path, opts = {}) {
  const res = await fetch(API + path + (opts.method ? "" : `?ref=${CONFIG.branch}&t=${Date.now()}`), {
    cache: "no-store",
    ...opts,
    headers: { Accept: "application/vnd.github+json", ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(opts.body ? { "Content-Type": "application/json" } : {}) },
    body: opts.body ? JSON.stringify(opts.body) : undefined
  });
  if (res.status === 404 && !opts.method) return null;
  if (!res.ok) throw new Error(`GitHub ${res.status}`);
  return res.json();
}
// Lee la lista de documentos (y el "sha" que GitHub exige para modificarla)
async function readManifest() {
  const f = await gh(MANIFEST);
  const raw = f ? JSON.parse(fromB64(f.content)) : [];
  return { list: (Array.isArray(raw) ? raw : []).map(safeDoc).filter(Boolean), sha: f ? f.sha : undefined };
}
// Aplica un cambio a la lista leyéndola fresca, para no pisar cambios previos
/* Los VISITANTES leen la lista desde raw.githubusercontent.com (sin límite de 60/hora de la API de GitHub).
   Se pide con un número que cambia cada minuto: GitHub sirve una copia compartida y fresca, sin saturarse. */
async function readPublic() {
  const bust = Math.floor(Date.now() / 6e4);
  for (const url of [RAW + MANIFEST + "?t=" + bust, MANIFEST + "?t=" + bust]) {        // 1º RAW; 2º la propia página como plan B
    try {
      const r = await fetch(url, { cache: "no-store" });
      if (r.status === 404) return [];                                                  // aún no hay documentos
      if (r.ok) { const raw = await r.json(); return (Array.isArray(raw) ? raw : []).map(safeDoc).filter(Boolean); }
    } catch { /* se intenta con el siguiente */ }
  }
  throw new Error("sin conexión");
}
async function mutate(fn, message) {
  const { list, sha } = await readManifest();
  const next = fn(list);
  await gh(MANIFEST, { method: "PUT", body: { message, content: toB64(JSON.stringify(next, null, 1)), sha, branch: CONFIG.branch } });
  docs = next; render();
}
function putFile(path, file, onProgress) {          // XMLHttpRequest para poder medir el avance de la subida
  return fileToB64(file).then((content) => new Promise((resolve, reject) => {
    const x = new XMLHttpRequest(); x.open("PUT", API + path);
    x.setRequestHeader("Accept", "application/vnd.github+json"); x.setRequestHeader("Authorization", `Bearer ${token}`); x.setRequestHeader("Content-Type", "application/json");
    x.upload.onprogress = (e) => { if (e.lengthComputable && onProgress) onProgress(e.loaded / e.total); };
    x.onload = () => (x.status >= 200 && x.status < 300 ? (onProgress && onProgress(1), resolve()) : reject(new Error("GitHub " + x.status)));
    x.onerror = () => reject(new Error("sin conexión"));
    x.send(JSON.stringify({ message: "Subir " + file.name, content, branch: CONFIG.branch }));
  }));
}
const upProg = (r) => { $("bar").max = 1; $("bar").value = r; $("saveBtn").textContent = "Subiendo… " + Math.round(r * 100) + "%"; };
let pendingUpload = null;                                   // archivo ya subido que aún no quedó en la lista (se borra si algo falla)
async function removeFile(path) {
  try {
    const f = await gh(path);
    if (f) await gh(path, { method: "DELETE", body: { message: "Eliminar " + path, sha: f.sha, branch: CONFIG.branch } });
  } catch { /* si ya no existe, seguimos */ }
}

/* ---------- Carga de la lista (al abrir y al volver a la pestaña) ---------- */
/* Pantalla de carga: se quita cuando llega la lista (mínimo 1.1 s para que se vea el logo) */
const splashT0 = performance.now(); let splashDone = false;
function hideSplash() {
  if (splashDone) return; splashDone = true;
  const s = $("splash"); if (!s) return;
  setTimeout(() => { s.classList.add("hide"); enter = true; render(); setTimeout(() => s.remove(), 600); setTimeout(() => { if (!spot() && /^#d-/.test(location.hash)) toast("Ese archivo ya no está disponible"); }, 450); }, Math.max(0, 1100 - (performance.now() - splashT0)));
}
setTimeout(hideSplash, 6000);

async function load() {
  if (!configured) { render(); return hideSplash(); }
  try {
    let list = null;
    if (token) { try { list = (await readManifest()).list; } catch {} }            // administrador: API (necesita datos frescos)
    docs = list || await readPublic();                                              // visitantes: RAW
    try { localStorage.setItem("last_list", JSON.stringify(docs)); } catch {}
    enter = true; render();
  } catch {                                                                         // sin internet: se muestra la última lista guardada
    try {
      docs = JSON.parse(localStorage.getItem("last_list") || "[]").map(safeDoc).filter(Boolean); enter = true; render();
      toast(docs.length ? "Sin conexión: mostrando la última lista guardada" : "No se pudo cargar la lista. Revisa tu conexión.");
    } catch { toast("No se pudo cargar la lista."); }
  } finally { hideSplash(); }
}
let hiddenAt = 0;
document.addEventListener("visibilitychange", () => {      // recarga la lista solo si saliste más de 1 minuto (ahorra datos y peticiones)
  if (document.hidden) { hiddenAt = Date.now(); return; }
  if (!picked && hiddenAt && Date.now() - hiddenAt > 6e4) load();
});

/* ---------- Dibujar tarjetas ---------- */
const GLYPH = {
  note: '<path d="M26 62V38l18-4v22" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round"/><circle cx="22" cy="62" r="5" fill="#fff"/><circle cx="40" cy="56" r="5" fill="#fff"/>',
  pic: '<circle cx="42" cy="40" r="4.5" fill="#fff"/><path d="M16 64l12-16 8 10 6-7 10 13z" fill="#fff"/>',
  play: '<path d="M26 40v22l20-11z" fill="#fff"/>',
  code: '<path d="M25 42l-9 10 9 10M39 42l9 10-9 10M35 40l-6 24" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>'
};
const sheetIcon = (t) => `<svg viewBox="0 0 64 78" fill="none" aria-hidden="true">
  <path d="M6 4h34l18 18v52H6z" fill="currentColor"/><path d="M40 4v18h18" fill="#fff" opacity=".35"/>
  ${t.icon ? GLYPH[t.icon] : `<text x="32" y="60" text-anchor="middle" font-size="30" font-weight="800" fill="#fff" font-family="sans-serif">${t.letter}</text>`}</svg>`;

const shareUrl = (d, s = "") => `${location.origin}${location.pathname}${s ? "?s=" + s : ""}#d-${d.id}`;      // ?s= dice por dónde se compartió (wa, mail, link)
function shareRow(d) {                                    // Ver · Enlace · WhatsApp · Correo
  const id = esc(d.id), uw = shareUrl(d, "wa"), um = shareUrl(d, "mail");
  return `<div class="share${d.type === "web" ? " n3" : ""}">
    ${d.type === "web" ? "" : `<button class="mini" type="button" data-act="view" data-id="${id}" aria-label="Vista previa">Ver</button>`}
    <button class="mini" type="button" data-act="copy" data-id="${id}" aria-label="Copiar enlace">Enlace</button>
    <a class="mini wa" href="https://wa.me/?text=${encodeURIComponent(d.title + " — " + uw)}" target="_blank" rel="noopener noreferrer">WhatsApp</a>
    <a class="mini mail" href="mailto:?subject=${encodeURIComponent(d.title)}&amp;body=${encodeURIComponent("Te comparto este archivo: " + um)}">Correo</a></div>`;
}
function buildCats() {                                    // chips de categoría (solo aparecen si hay categorías)
  const cats = [...new Set(docs.filter(visible).map((d) => d.category).filter(Boolean))].sort((a, b) => a.localeCompare(b, "es"));
  if (catFilter && !cats.includes(catFilter)) catFilter = "";
  const box = $("catChips"); box.hidden = !cats.length; box.replaceChildren();
  for (const c of ["", ...cats]) { const b = document.createElement("button"); b.type = "button"; b.className = "chip" + (c === catFilter ? " on" : ""); b.dataset.c = c; b.textContent = c || "Todas las categorías"; box.append(b); }
}
function render() {
  buildCats();
  const list = docs.filter((d) => visible(d) && (filter === "all" || d.type === filter) && (!catFilter || d.category === catFilter) &&
    norm(`${d.title} ${d.description} ${d.fileName} ${d.ext} ${d.category} ${d.zipInfo || ""} ${d.type === "web" ? "web html css javascript sitio zip" : ""}`).includes(term));
  list.sort((a, b) => (b.featured - a.featured) || SORTS[sortBy](a, b));          // los destacados van primero
  $("count").textContent = list.length ? `${list.length} documento${list.length > 1 ? "s" : ""}` : "";
  $("empty").hidden = list.length > 0;
  $("empty").textContent = !configured ? "Falta poner tu usuario y repositorio en config.js."
    : docs.length ? "No hay resultados. Prueba con otra búsqueda o filtro." : "Aún no hay documentos publicados.";

  const anim = enter; enter = false;   // la animación de entrada solo corre al cargar o cambiar de filtro
  $("grid").innerHTML = list.map((d, i) => {
    const t = TYPES[d.ext] || TYPES.docx;
    return `<article class="card ${t.key}${anim ? " in" : ""}${d.id === freshId ? " fresh" : ""}" data-card="${esc(d.id)}">
      <div class="thumb">${sheetIcon(t)}<span class="badge">${t.label} .${esc(d.ext)}</span>${Date.now() - new Date(d.updatedAt) < 6048e5 ? '<span class="tag">Nuevo</span>' : ""}</div>
      <div class="body">
        <h3>${esc(d.title).replace(/([_.-])/g, "$1\u200B")}</h3><p>${esc(d.description)}</p>
        <div class="meta"><span>Actualizado ${fmtDate(new Date(d.updatedAt))}</span><span>${fmtSize(d.size)}</span>${d.zipInfo ? `<span class="zipc">${esc(d.zipInfo)}</span>` : ""}${d.featured ? '<span class="sch star">★ Destacado</span>' : ""}${d.category ? `<span class="cat">${esc(d.category)}</span>` : ""}${d.lock ? '<span class="sch lockc">Con contraseña</span>' : ""}${schedChips(d)}</div>
        <a class="dl" href="${RAW + encodeURI(d.path)}" download="${esc(d.fileName)}" rel="noopener"><span class="fill"></span><span class="walk"></span><span class="lbl">Descargar</span></a>
        ${shareRow(d)}
        ${isAdmin ? `<div class="adm">
          <button class="btn ghost" data-act="edit" data-id="${esc(d.id)}" type="button">Editar / reemplazar</button>
          ${d.lock ? `<button class="btn ghost" data-act="pass" data-id="${esc(d.id)}" type="button">Contraseña</button>` : ""}
          <button class="btn ghost danger" data-act="del" data-id="${esc(d.id)}" type="button">Eliminar</button></div>` : ""}
      </div></article>`;
  }).join("");
  $("grid").querySelectorAll(".card").forEach((el, i) => el.style.setProperty("--i", Math.min(i, 12)));
  lastSig = docs.filter(visible).map((d) => d.id).join(",");
}

/* ---------- Búsqueda y filtros ---------- */
$("search").addEventListener("input", (e) => { term = norm(e.target.value.trim()); $("searchX").hidden = !e.target.value; render(); });
$("searchX").addEventListener("click", () => { $("search").value = ""; $("searchX").hidden = true; term = ""; render(); $("search").focus(); });
$("sortSel").addEventListener("change", (e) => { sortBy = e.target.value; enter = true; render(); });
$("chips").addEventListener("click", (e) => {
  const b = e.target.closest(".chip"); if (!b) return;
  filter = b.dataset.f; enter = true;
  document.querySelectorAll(".chip").forEach((c) => c.classList.toggle("on", c === b));
  render();
});

/* ---------- Modo administrador (token de GitHub) ---------- */
function setAdmin(on) {
  isAdmin = on; touchIdle(true);
  $("adminPanel").hidden = !on;
  $("adminBtn").textContent = on ? "Salir del modo administrador" : "Modo administrador";
  if (!on) resetForm();
  render();
}
// Comprueba que el token realmente puede escribir en tu repositorio
let tokenWhy = "", repoKB = 0;
async function verifyToken() {
  try {
    const r = await fetch(`https://api.github.com/repos/${CONFIG.owner}/${CONFIG.repo}`, { headers: { Authorization: `Bearer ${token}` } });
    if (r.status === 401) { tokenWhy = "Token incorrecto o vencido. Crea uno nuevo en GitHub."; return false; }
    if (!r.ok) { tokenWhy = "Este token no tiene acceso al repositorio " + CONFIG.repo + ". Al crearlo elige ese repositorio."; return false; }
    const info = await r.json(); repoKB = +info.size || 0;
    if (info.permissions?.push !== true) { tokenWhy = "El token no puede escribir. Activa Contents: Read and write."; return false; }
    return true;
  } catch { tokenWhy = "No hay conexión con GitHub. Revisa tu internet."; return false; }
}
$("adminBtn").addEventListener("click", () => {
  if (!configured) return toast("Primero configura tu usuario y repositorio en config.js");
  if (isAdmin) { token = ""; sessionStorage.removeItem("gh_token"); return setAdmin(false); }
  openLogin();
});
$("loginCancel").addEventListener("click", () => $("loginDlg").close());
function openLogin() {
  hidePw(); $("loginErr").hidden = true; $("pass").value = "";
  try { $("admUser").value = localStorage.getItem("admin_name") || ""; } catch {}      // solo se recuerda el nombre, NUNCA el token
  $("loginDlg").showModal();
}
$("loginForm").addEventListener("submit", async (e) => {
  e.preventDefault(); const go = $("loginGo"), name = cleanText($("admUser").value.trim(), 40);
  token = $("pass").value.replace(/\s/g, "");                                       // quita espacios o saltos de línea del pegado
  const fail = (msg) => { token = ""; $("loginErr").textContent = msg; $("loginErr").hidden = false; const f = $("loginForm"); f.classList.remove("shake"); void f.offsetWidth; f.classList.add("shake"); SFX.play("error"); };
  if (token.length < 20) return fail("Pega tu token de GitHub completo (empieza con github_pat_ o ghp_).");
  go.disabled = true; go.classList.add("busy"); go.textContent = "Verificando…";
  try {
    if (!(await verifyToken())) return fail(tokenWhy);
    try { sessionStorage.setItem("gh_token", token); localStorage.setItem("admin_name", name); localStorage.setItem("no_stats", "1"); } catch {}      // tus propias visitas no cuentan
    $("loginDlg").close(); setAdmin(true); toast(name ? `Hola, ${name}. Modo administrador activado` : "Modo administrador activado"); SFX.play("unlock"); burst(innerWidth / 2, 170, 60);
  } finally { go.disabled = false; go.classList.remove("busy"); go.textContent = "Entrar"; }
});
if (token) verifyToken().then((ok) => ok ? setAdmin(true) : (token = "", sessionStorage.removeItem("gh_token")));

/* ---------- Formulario: elegir / arrastrar archivo ---------- */
const PRESET = { "1h": 36e5, "24h": 864e5, "7d": 6048e5, "30d": 2592e6 };
const p2 = (n) => String(n).padStart(2, "0");
const toLocalInput = (iso) => { const d = new Date(iso); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}T${p2(d.getHours())}:${p2(d.getMinutes())}`; };
function syncSched() {                                   // muestra el calendario solo cuando eliges "fecha y hora"
  for (const [sel, inp] of [["pubSel", "pubAt"], ["expSel", "expAt"]]) {
    const on = $(sel).value === "custom"; $(inp).hidden = !on;
    if (on && !$(inp).value) $(inp).value = toLocalInput(Date.now() + 36e5);
  }
}
["pubSel", "expSel"].forEach((id) => $(id).addEventListener("change", syncSched));
function readSched() {
  const pub = $("pubSel").value === "custom" && $("pubAt").value ? new Date($("pubAt").value) : null;
  const base = pub || new Date(); let exp = null;
  if ($("expSel").value === "custom") exp = $("expAt").value ? new Date($("expAt").value) : null;
  else if (PRESET[$("expSel").value]) exp = new Date(base.getTime() + PRESET[$("expSel").value]);
  if ((pub && isNaN(pub)) || (exp && isNaN(exp))) return { err: "Revisa las fechas elegidas" };
  if (exp && exp <= base) return { err: "La fecha de eliminación debe ser posterior a la de publicación" };
  return { pub, exp };
}
function fillSched(d) {
  $("pubSel").value = d.publishAt ? "custom" : "now"; $("expSel").value = d.expiresAt ? "custom" : "never";
  syncSched(); if (d.publishAt) $("pubAt").value = toLocalInput(d.publishAt); if (d.expiresAt) $("expAt").value = toLocalInput(d.expiresAt);
}
async function sniff(file) {                // firma real del archivo (no basta con la extensión)
  const b = new Uint8Array(await file.slice(0, 12).arrayBuffer()); let e = ext(file.name); if (e === "jpeg") e = "jpg";
  const zip = b[0] === 0x50 && b[1] === 0x4B, ole = b[0] === 0xD0 && b[1] === 0xCF && b[2] === 0x11 && b[3] === 0xE0;
  switch (e) {
    case "docx": case "xlsx": case "pptx": return zip;                                           // Office moderno = ZIP
    case "doc": case "xls": case "ppt": return ole;                                              // Office antiguo = OLE
    case "png": return [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A].every((v, i) => b[i] === v);
    case "jpg": return b[0] === 0xFF && b[1] === 0xD8 && b[2] === 0xFF;
    case "mp3": return (b[0] === 0x49 && b[1] === 0x44 && b[2] === 0x33) || (b[0] === 0xFF && (b[1] & 0xE0) === 0xE0);   // etiqueta ID3 o cabecera de audio
    case "zip": return b[0] === 0x50 && b[1] === 0x4B && b[2] === 0x03 && b[3] === 0x04;          // ZIP con contenido
    case "mp4": return b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70;         // "ftyp"
    default: return false;
  }
}
/* Verifica un ZIP SIN descomprimirlo: lee su índice y comprueba que traiga HTML (y cuenta CSS y JS). */
const ZIP_BAD = /\.(exe|bat|cmd|com|msi|scr|ps1|vbs|dll|jar|apk|lnk)$/i;
async function inspectZip(file) {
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
async function setFile(file) {
  if (!file) return;
  if (!OKEXT.includes(ext(file.name))) return toast("Formatos permitidos: Word, Excel, PowerPoint, .jpg, .png, .mp3, .mp4 y .zip (web)");
  if (file.size > 30 * 1048576) return toast("El archivo supera 30 MB. Comprímelo antes de subirlo.");
  if (!(await sniff(file))) { picked = null; $("file").value = ""; return toast("El contenido no coincide con su extensión. Archivo rechazado."); }
  let zi = "";
  if (ext(file.name) === "zip") {
    const r = await inspectZip(file).catch(() => ({ ok: false, why: "no se pudo leer" }));
    if (!r.ok) { picked = null; pickedZip = ""; $("file").value = ""; $("drop").classList.remove("picked"); $("dropText").textContent = "Arrastra aquí tu archivo o toca para elegirlo"; return toast("ZIP rechazado: " + r.why); }
    zi = r.info; toast("ZIP verificado: " + r.info + (r.index ? "" : " (sin index.html en la raíz)"));
  }
  picked = file; pickedZip = zi;
  $("drop").classList.remove("picked"); void $("drop").offsetWidth; $("drop").classList.add("picked"); $("drop").dataset.t = TYPES[ext(file.name)].key; SFX.play("pick");
  $("dropText").textContent = `${file.name} (${fmtSize(file.size)})`;
  if (!$("title").value) $("title").value = cleanText(file.name.replace(/\.[^.]+$/, ""), 90);
  showTab(1);
}
$("file").addEventListener("change", (e) => setFile(e.target.files[0]));
["dragover", "dragenter"].forEach((ev) => $("drop").addEventListener(ev, (e) => { e.preventDefault(); $("drop").classList.add("over"); }));
["dragleave", "drop"].forEach((ev) => $("drop").addEventListener(ev, () => $("drop").classList.remove("over")));
$("drop").addEventListener("drop", (e) => { e.preventDefault(); setFile(e.dataTransfer.files[0]); });

function resetForm() {
  editing = null; picked = null; pickedZip = ""; $("docForm").reset(); syncSched(); $("bar").hidden = true;
  $("dropText").textContent = "Arrastra aquí tu archivo o toca para elegirlo";
  $("formTitle").textContent = "Publicar un documento"; $("saveBtn").textContent = "Publicar";
  $("saveBtn").disabled = false; $("saveBtn").classList.remove("busy"); $("lockBox").hidden = true; setupLockUI(null); hidePw(); showTab(0); closePub(); $("drop").classList.remove("picked");
}
$("cancelBtn").addEventListener("click", resetForm); $("pubX").addEventListener("click", resetForm);
$("pubDlg").addEventListener("cancel", (e) => { e.preventDefault(); resetForm(); });
function showTab(n) { document.querySelectorAll(".tab").forEach((b) => b.classList.toggle("on", +b.dataset.tab === n)); document.querySelectorAll(".pane").forEach((p) => p.classList.toggle("on", +p.dataset.pane === n)); }
document.querySelectorAll(".tab").forEach((b) => b.addEventListener("click", () => showTab(+b.dataset.tab)));
const openPub = () => { fillCats(); if (!$("pubDlg").open) $("pubDlg").showModal(); }, closePub = () => { if ($("pubDlg").open) $("pubDlg").close(); };
$("lockOn").addEventListener("change", () => { $("lockBox").hidden = !$("lockOn").checked; });
$("btnNew").addEventListener("click", () => { resetForm(); openPub(); });
$("btnOut").addEventListener("click", () => $("adminBtn").click());
$("btnStats").addEventListener("click", () => openStats());
function pwLevel(p) {                                       // 0 vacía · 1 débil · 2 aceptable · 3 buena · 4 excelente
  if (!p) return 0;
  const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(p)).length;
  if (p.length < 12 || new Set(p).size < 5) return 1;
  if (/^(.)\1+$/.test(p) || /(1234|abcd|qwer|contrase|password)/i.test(p)) return 1;
  const score = (p.length >= 16 ? 2 : p.length >= 14 ? 1 : 0) + (kinds >= 3 ? 1 : 0) + (kinds === 4 ? 1 : 0);
  if (kinds < 2) return 2;                                  // solo un tipo de carácter: nunca más que "Aceptable"
  return score >= 3 ? 4 : score >= 1 ? 3 : 2;
}
const PW_TXT = ["", "Débil: usa 12 o más caracteres y mezcla letras y números", "Aceptable", "Buena", "Excelente"];
$("lockPass").addEventListener("input", () => { const l = pwLevel($("lockPass").value); $("pwMeter").dataset.lv = l; $("pwTxt").textContent = PW_TXT[l]; });

$("btnRestore").addEventListener("click", () => $("restoreFile").click());
$("restoreFile").addEventListener("change", async (e) => {   // restaura desde un respaldo: añade lo que falta, no toca lo existente
  const f = e.target.files[0]; e.target.value = ""; if (!f) return;
  try {
    if (f.size > 5 * 1048576) return toast("El respaldo es demasiado grande");
    const raw = JSON.parse(await f.text());
    const list = (Array.isArray(raw) ? raw : []).map(safeDoc).filter(Boolean);
    if (!list.length) return toast("Ese archivo no parece un respaldo válido");
    const have = new Set((await readManifest()).list.map((d) => d.id)), add = list.filter((d) => !have.has(d.id));
    if (!add.length) return toast("No falta nada: todo ya está en la lista");
    if (!confirm("Se añadirán " + add.length + " archivo(s) a la lista. Los archivos en sí deben seguir en el repositorio. ¿Continuar?")) return;
    await mutate((l) => { const ids = new Set(l.map((d) => d.id)); return [...add.filter((d) => !ids.has(d.id)), ...l]; }, "Restaurar respaldo (" + add.length + ")");
    toast("Restaurados " + add.length + " archivo(s)"); load();
  } catch (err) { console.error(err); toast("No se pudo restaurar el respaldo"); }
});
$("btnBackup").addEventListener("click", async () => {     // descarga la lista de archivos (títulos, categorías, fechas, protección); no incluye los archivos en sí
  try {
    const { list } = await readManifest();
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(list, null, 1)], { type: "application/json" }));
    a.download = "respaldo-biblioteca-" + new Date().toISOString().slice(0, 10) + ".json"; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000); toast("Respaldo descargado (" + list.length + " archivos)");
  } catch { toast("No se pudo crear el respaldo"); }
});
document.addEventListener("keydown", (e) => {                // "/" va a la búsqueda · Esc la limpia
  const t = e.target, typing = t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable);
  if (e.key === "/" && !typing && !e.ctrlKey && !e.metaKey && !e.altKey && !document.querySelector("dialog[open]")) { e.preventDefault(); $("search").focus(); }
  else if (e.key === "Escape" && t === $("search") && $("search").value) { $("searchX").click(); }
});
addEventListener("offline", () => toast("Sin conexión: verás lo ya guardado"));
addEventListener("online", () => { toast("Conexión recuperada"); if (!picked) load(); });
$("btnClean").addEventListener("click", () => { if (!docs.some((d) => isExpired(d))) return toast("No hay archivos vencidos"); purgeExpired(0); });

/* ---------- Publicar o guardar cambios ---------- */
$("docForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const title = cleanText($("title").value.trim(), 90), description = cleanText($("desc").value.trim(), 300);
  if (!editing && !picked) { showTab(0); return toast("Elige un archivo para publicar"); }
  if (!title) { showTab(1); return toast("Escribe un título"); }
  const sc = readSched(); if (sc.err) { showTab(2); return toast(sc.err); }
  const lockOn = $("lockOn").checked, lu = $("lockUser").value.trim(), lp = $("lockPass").value, lp2 = $("lockPass2").value;
  if (lockOn && !picked && !editing) { showTab(2); return toast("Elige primero el archivo que quieres proteger"); }
  if (lockOn && (lu.length < 3 || lp.length < 12)) { showTab(2); return toast("Usuario de mínimo 3 letras y contraseña de mínimo 12 caracteres"); }
  if (lockOn && lp !== lp2) { showTab(2); return toast("Las dos contraseñas no coinciden"); }
  if (picked && editing && editing.lock && !lockOn && !confirm("Este archivo está protegido. Si lo reemplazas sin marcar la protección, quedará público. ¿Continuar?")) return;
  if (!editing && docs.some((d) => norm(d.title) === norm(title)) && !confirm("Ya existe un archivo con el título «" + title + "». ¿Publicar de todos modos?")) return;
  const reLock = !!(lockOn && !picked && editing && editing.lock); let oldKey = null;     // cambiar usuario/contraseña sin volver a subir el archivo
  if (reLock) {
    const sv = vaultGet(editing.id), ou = sv ? sv.u : $("oldUser").value.trim(), op = sv ? sv.p : $("oldPass").value;
    try { oldKey = await deriveKey(ou, op, unb64(editing.lock.s), editing.lock.n); await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(editing.lock.ci) }, oldKey, unb64(editing.lock.c)); }
    catch { showTab(2); $("oldBox").hidden = false; return toast(sv ? "La contraseña guardada ya no coincide. Escribe la actual o vuelve a elegir el archivo." : "El usuario o la contraseña actual no coinciden"); }
  }
  $("saveBtn").classList.add("busy"); $("saveBtn").textContent = picked ? "Subiendo…" : "Guardando…";
  $("saveBtn").disabled = true; $("bar").removeAttribute("value"); $("bar").hidden = false; // barra indeterminada
  try {
    const patch = { title, description, updatedAt: new Date().toISOString(), publishAt: sc.pub ? sc.pub.toISOString() : null, expiresAt: sc.exp ? sc.exp.toISOString() : null,
      category: cleanText($("catIn").value.trim(), 24), featured: $("featIn").checked };
    if (picked) {                                   // archivo nuevo (publicar o reemplazar)
      const e2 = ext(picked.name);
      let up = picked, lock = null;
      if (lockOn) { $("saveBtn").textContent = "Cifrando…"; const enc = await encryptFile(picked, lu, lp); up = enc.file; lock = enc.lock; $("saveBtn").textContent = "Subiendo…"; }
      const path = `files/${Date.now()}_${picked.name.replace(/[^\w.\-]/g, "_").slice(-100)}${lock ? ".enc" : ""}`;
      await putFile(path, up, upProg); pendingUpload = path;
      Object.assign(patch, { path, fileName: picked.name, size: picked.size, ext: e2, type: TYPES[e2].key, lock, zipInfo: e2 === "zip" ? pickedZip : "" });
    } else if (editing && !editing.lock && lockOn) {          // proteger un archivo ya publicado: se baja, se cifra aquí y se sube de nuevo
      $("saveBtn").textContent = "Protegiendo…";
      const res = await fetch(RAW + encodeURI(editing.path), { cache: "no-store" }); if (!res.ok) throw new Error("No se pudo leer el archivo actual");
      const enc = await encryptFile(new File([await res.arrayBuffer()], editing.fileName), lu, lp);
      const path = `files/${Date.now()}_${editing.fileName.replace(/[^\w.\-]/g, "_").slice(-100)}.enc`;
      await putFile(path, enc.file, upProg); pendingUpload = path; Object.assign(patch, { path, lock: enc.lock });
    } else if (reLock) {                                       // descifra con la contraseña actual y vuelve a cifrar con la nueva
      $("saveBtn").textContent = "Cambiando…";
      const res = await fetch(RAW + encodeURI(editing.path), { cache: "no-store" }); if (!res.ok) throw new Error("No se pudo leer el archivo actual");
      const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(editing.lock.i) }, oldKey, await res.arrayBuffer());
      const enc = await encryptFile(new File([plain], editing.fileName), lu, lp);
      const path = `files/${Date.now()}_${editing.fileName.replace(/[^\w.\-]/g, "_").slice(-100)}.enc`;
      await putFile(path, enc.file, upProg); pendingUpload = path; Object.assign(patch, { path, lock: enc.lock });
    }
    if (editing) {
      await mutate((l) => l.map((d) => d.id === editing.id ? { ...d, ...patch } : d), "Actualizar " + title); pendingUpload = null;
      if (patch.path) await removeFile(editing.path);   // borra el archivo anterior
      if ("lock" in patch) { if (patch.lock && $("rememberOn").checked) vaultSet(editing.id, lu, lp); else vaultDel(editing.id); }
      toast("Cambios guardados");
    } else {
      const nd = { id: crypto.randomUUID(), ...patch };
      freshId = nd.id; setTimeout(() => (freshId = null), 2500);
      await mutate((l) => [nd, ...l], "Publicar " + title); pendingUpload = null;
      if (nd.lock && $("rememberOn").checked) vaultSet(nd.id, lu, lp);
      toast("Publicado", { label: "Eliminar", fn: () => del(nd) }); SFX.play("success"); burst(innerWidth / 2, innerHeight / 2.5, 100);
    }
    resetForm();
  } catch (err) {
    console.error(err); if (pendingUpload) { removeFile(pendingUpload); pendingUpload = null; }
    toast(/GitHub (401|403|404)/.test(String(err && err.message)) ? "Error al guardar. Revisa que tu token tenga permiso Contents: Read and write." : "No se pudo guardar. Revisa tu conexión e inténtalo de nuevo.");
    $("saveBtn").disabled = false; $("bar").hidden = true; $("saveBtn").classList.remove("busy"); $("saveBtn").textContent = editing ? "Guardar cambios" : "Publicar";
  }
});

/* ---------- Editar / eliminar desde las tarjetas ---------- */
$("grid").addEventListener("click", async (e) => {
  const b = e.target.closest("[data-act]"); if (!b) return;
  const d = docs.find((x) => x.id === b.dataset.id); if (!d) return;
  if (b.dataset.act === "view") return openPreview(d);
  if (b.dataset.act === "copy") return copyLink(d);
  if (!isAdmin) return;
  if (b.dataset.act === "edit" || b.dataset.act === "pass") {
    resetForm(); editing = d;
    $("title").value = d.title; $("desc").value = d.description; fillSched(d); $("catIn").value = d.category || ""; $("featIn").checked = !!d.featured;
    $("dropText").textContent = "Toca para reemplazar el archivo (opcional)";
    $("formTitle").textContent = "Editar: " + d.title; $("saveBtn").textContent = "Guardar cambios";
    openPub(); setupLockUI(d); if (b.dataset.act === "pass") showTab(2);
  } else del(d);
});

async function del(d) {
  if (!confirm(`¿Eliminar "${d.title}"? Esta acción no se puede deshacer.`)) return;
  const card = document.querySelector(`[data-card="${d.id}"]`);
  if (card) { card.classList.add("out"); await new Promise((r) => setTimeout(r, 320)); }
  try {
    await mutate((l) => l.filter((x) => x.id !== d.id), "Eliminar " + d.title);
    await removeFile(d.path); vaultDel(d.id); toast("Eliminado"); SFX.play("del");
  } catch { card?.classList.remove("out"); toast("No se pudo eliminar"); }
}

load();

/* =====================================================================
   PASOS PARA PONERLO EN MARCHA (todo gratis, sin tarjeta)
   1. Crea cuenta en github.com → New repository → nombre "documentos",
      PÚBLICO, marca "Add a README".
   2. En el repo: Add file → Upload files → sube index.html, styles.css y
      app.js (después de editar CONFIG arriba) → Commit.
   3. Settings → Pages → Source: "Deploy from a branch" → Branch: main,
      carpeta / (root) → Save. En ~1 minuto tu sitio estará en
      https://TU_USUARIO.github.io/documentos/
   4. Crea tu token (tu "contraseña de administrador"):
      foto de perfil → Settings → Developer settings → Personal access
      tokens → Fine-grained tokens → Generate new token.
        · Repository access: "Only select repositories" → solo "documentos"
        · Permissions → Repository permissions → Contents: Read and write
      Genera y copia el token (empieza con github_pat_…).
   5. Abre tu sitio → "Modo administrador" → pega el token. Queda guardado
      en ese navegador hasta que pulses "Salir".

   NOTAS
   · Todo lo que publiques queda en un repo público: cualquiera con el enlace
     puede verlo (es lo que quieres para las descargas).
   · El token da control de ese repo: no lo compartas. Si lo pierdes,
     revócalo en GitHub y crea otro.
   · Los visitantes ven los cambios al abrir la página o al volver a la
     pestaña (no es en tiempo real). GitHub limita las consultas anónimas a
     60 por hora por visitante, más que suficiente para este uso.
   · Límite por archivo: 30 MB.
   ===================================================================== */

/* =====================================================================
   EFECTOS VISUALES (luz, inclinación 3D y partículas)
   ===================================================================== */
const heroEl = document.querySelector(".top");
heroEl.addEventListener("pointermove", (e) => {            // luz que sigue al dedo / cursor
  const r = heroEl.getBoundingClientRect();
  heroEl.style.setProperty("--mx", e.clientX - r.left + "px"); heroEl.style.setProperty("--my", e.clientY - r.top + "px");
});
$("grid").addEventListener("pointermove", (e) => {         // tarjetas que se inclinan en 3D
  const c = e.target.closest(".card"); if (!c) return;
  const r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
  c.style.setProperty("--ry", ((x - .5) * 10).toFixed(1) + "deg"); c.style.setProperty("--rx", ((.5 - y) * 10).toFixed(1) + "deg");
  c.style.setProperty("--px", x * 100 + "%"); c.style.setProperty("--py", y * 100 + "%");
});
$("grid").addEventListener("pointerout", (e) => {
  const c = e.target.closest(".card");
  if (c && !c.contains(e.relatedTarget)) { c.style.setProperty("--rx", "0deg"); c.style.setProperty("--ry", "0deg"); }
});
(function particles() {                                    // partículas de colores en el encabezado
  const cv = $("fx"), ctx = cv.getContext("2d"), cols = ["#5B93FF", "#3DDC84", "#FF8A5C", "#9FB4D6"];
  if (matchMedia("(prefers-reduced-motion:reduce)").matches) return;
  let W, H, ps = [];
  const size = () => {
    W = cv.width = cv.offsetWidth; H = cv.height = cv.offsetHeight;
    ps = Array.from({ length: Math.min(60, W / 12) }, () => ({ x: Math.random() * W, y: Math.random() * H, r: Math.random() * 1.8 + .4,
      vx: (Math.random() - .5) * .25, vy: -Math.random() * .35 - .05, c: cols[Math.random() * 4 | 0] }));
  };
  size(); addEventListener("resize", size);
  (function tick() {
    ctx.clearRect(0, 0, W, H);
    for (const p of ps) {
      p.x += p.vx; p.y += p.vy; if (p.y < -5) { p.y = H + 5; p.x = Math.random() * W; }
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.3); ctx.fillStyle = ctx.shadowColor = p.c; ctx.shadowBlur = 8; ctx.fill();
    }
    requestAnimationFrame(tick);
  })();
})();

/* =====================================================================
   DESCARGA CON ANIMACIÓN (sin abrir otra pantalla): el botón se llena
   mientras baja el archivo y luego se guarda con su nombre original.
   ===================================================================== */
// Un personaje distinto por tipo de archivo (se dibujan con SVG y se animan con CSS)
const CHARS = {
  ppt: `<svg class="ch" viewBox="0 0 56 64"><g class="wb"><circle cx="24" cy="13" r="6" fill="currentColor"/><path d="M24 20v17" stroke="currentColor" stroke-width="5" stroke-linecap="round"/><path d="M24 25l11-9" stroke="currentColor" stroke-width="4" stroke-linecap="round"/><rect x="30" y="1" width="24" height="16" rx="2" fill="currentColor"/><path d="M34 6h10M34 11h16" class="sv-s" stroke-width="2" stroke-linecap="round"/><g class="leg"><path d="M24 37v17" stroke="currentColor" stroke-width="5" stroke-linecap="round"/></g><g class="leg r"><path d="M24 37v17" stroke="currentColor" stroke-width="5" stroke-linecap="round"/></g></g></svg>`,
  word: `<svg class="ch" viewBox="0 0 56 56"><g class="wr"><path d="M8 48l3-11L38 10l8 8-27 27z" fill="currentColor"/><path d="M8 48l3-11 8 8z" class="sv-f" opacity=".55"/><path d="M40 8l4-4 8 8-4 4z" fill="currentColor" opacity=".6"/></g></svg>`,
  excel: `<svg class="ch" viewBox="0 0 48 48"><g class="ro"><circle cx="24" cy="24" r="21" fill="currentColor"/><text x="24" y="33" text-anchor="middle" font-size="28" font-weight="800" font-family="sans-serif" class="sv-f">\u03A3</text></g></svg>`
};
Object.assign(CHARS, {
  audio: `<svg class="ch" viewBox="0 0 48 48"><g class="hopn"><path d="M18 36V12l18-4v24" stroke="currentColor" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round"/><circle cx="14" cy="36" r="6" fill="currentColor"/><circle cx="32" cy="32" r="6" fill="currentColor"/></g></svg>`,
  img: `<svg class="ch" viewBox="0 0 56 48"><g class="cam"><rect x="4" y="12" width="48" height="30" rx="6" fill="currentColor"/><rect x="18" y="6" width="14" height="8" rx="2" fill="currentColor"/><circle cx="28" cy="27" r="10" class="sv-f"/><circle cx="28" cy="27" r="6" fill="currentColor"/></g><circle class="flash" cx="46" cy="19" r="3.2" fill="#fff"/></svg>`,
  video: `<svg class="ch" viewBox="0 0 48 48"><g class="ro"><circle cx="24" cy="24" r="21" fill="currentColor"/><circle cx="24" cy="12" r="5" class="sv-f"/><circle cx="35" cy="30" r="5" class="sv-f"/><circle cx="13" cy="30" r="5" class="sv-f"/><circle cx="24" cy="24" r="3" class="sv-f"/></g></svg>`
});
CHARS.web = `<svg class="ch" viewBox="0 0 48 48"><g class="hopn"><rect x="4" y="8" width="40" height="32" rx="7" fill="currentColor"/><path class="sv-s" fill="none" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" d="M19 19l-6 5 6 5M29 19l6 5-6 5M26 17l-4 14"/></g></svg>`;
const SAYS = { web: "Empaquetando tu sitio web…",  ppt: "Descargando tu presentación…", word: "Escribiendo tu documento…", excel: "Calculando tu hoja de cálculo…", audio: "Descargando tu audio…", img: "Revelando tu imagen…", video: "Cargando tu video…" };

/* Tarjeta de descarga: pequeña, flotante y del color de cada tipo de archivo */
const hud = (() => {
  const el = document.createElement("div"); el.id = "dlHud"; el.className = "dlhud"; el.setAttribute("role", "status"); el.setAttribute("aria-live", "polite");
  el.innerHTML = '<div class="dh-ic"></div><div class="dh-main"><div class="dh-top"><b class="dh-name"></b><span class="dh-pct">0%</span></div><div class="dh-bar"><i></i></div><div class="dh-sub"><span class="dh-msg"></span><span class="dh-size"></span></div></div>';
  document.body.append(el);
  const q = (s2) => el.querySelector(s2); let tm = 0;
  return {
    open(kind, name, msg, icon) { clearTimeout(tm); el.dataset.k = kind; el.classList.remove("done"); q(".dh-ic").innerHTML = icon; q(".dh-name").textContent = name; q(".dh-msg").textContent = msg; q(".dh-size").textContent = ""; this.set(0); el.classList.add("on"); },
    set(p) { el.style.setProperty("--p", (p / 100).toFixed(3)); q(".dh-pct").textContent = Math.round(p) + "%"; },
    size(got, total) { q(".dh-size").textContent = total ? fmtSize(got) + " / " + fmtSize(total) : fmtSize(got); },
    msg(t) { q(".dh-msg").textContent = t; },
    done(t) { el.classList.add("done"); q(".dh-msg").textContent = t; this.set(100); tm = setTimeout(() => this.close(), 3000); },
    close() { clearTimeout(tm); el.classList.remove("on"); }
  };
})();
$("grid").addEventListener("click", async (e) => {
  const a = e.target.closest(".dl"); if (!a) return;
  e.preventDefault();
  if (a.classList.contains("busy")) return;
  const doc = docs.find((x) => x.id === a.closest(".card").dataset.card); let key = null;
  if (doc && doc.lock) { if (!$("unlockDlg")) return toast("Actualiza index.html para usar descargas protegidas"); key = await askUnlock(doc); if (!key) return; }
  askNotif();
  const lbl = a.querySelector(".lbl"), fill = a.querySelector(".fill"), card = a.closest(".card"), t0 = Date.now();
  const kind = ["excel", "word", "audio", "img", "video", "web"].find((k) => card.classList.contains(k)) || "ppt";
  let real = 8, shown = 8; const MIN = 2600;      // el personaje tarda al menos 2.6 s en cruzar, aunque el archivo baje al instante
  const prog = (p) => { shown = p; fill.style.width = p + "%"; a.style.setProperty("--p", p / 100); hud.set(p); };
  a.querySelector(".walk").innerHTML = CHARS[kind];
  hud.open(kind, doc ? doc.title : a.getAttribute("download"), SAYS[kind], sheetIcon((doc && TYPES[doc.ext]) || TYPES.pptx));
  SFX.play("start"); a.classList.add("busy"); lbl.textContent = SAYS[kind]; prog(8);
  const timer = setInterval(() => prog(Math.max(shown, Math.min(real, 8 + Math.min(1, (Date.now() - t0) / MIN) * 92))), 70);
  try {
    const res = await fetch(a.href); if (!res.ok) throw new Error(res.status);
    const total = +res.headers.get("content-length") || 0, rd = res.body.getReader(), parts = []; let got = 0;
    for (;;) {
      const { done, value } = await rd.read(); if (done) break;
      parts.push(value); got += value.length; hud.size(got, total);
      real = total ? Math.max(8, got / total * 100) : Math.min(90, 8 + got / 5e4);
    }
    real = 100; while (shown < 100) await new Promise((r) => setTimeout(r, 70));
    clearInterval(timer);
    let blob = new Blob(parts);
    if (key) hud.msg("Descifrando…");
    if (key) blob = new Blob([await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(doc.lock.i) }, key, await blob.arrayBuffer())]);
    const url = URL.createObjectURL(blob), s = document.createElement("a");
    s.href = url; s.download = a.getAttribute("download"); document.body.append(s); s.click(); s.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    a.classList.add("done"); lbl.textContent = "¡Descargado!"; hud.done("✓ ¡Listo! Búscalo en tus descargas"); if (doc) track("/descarga/" + doc.id, doc.title, true);
    SFX.play("success"); const rc = a.getBoundingClientRect(); burst(rc.left + rc.width / 2, rc.top + 10, 80);
    notify("Descarga completa", a.getAttribute("download"));
  } catch { clearInterval(timer); hud.close(); if (key) toast("No se pudo abrir el archivo protegido"); else if (a.href.startsWith(RAW)) window.open(a.href, "_blank", "noopener,noreferrer"); }      // si algo falla, abre el archivo de forma normal
  setTimeout(() => { a.classList.remove("busy", "done"); lbl.textContent = "Descargar"; prog(0); }, 1900);
});

/* =====================================================================
   SONIDOS Y EFECTOS AL PRESIONAR
   Los sonidos se generan con Web Audio (no hay archivos de audio) y
   todo vive en estos 3 archivos, listo para GitHub Pages.
   ===================================================================== */
const SFX = (() => {
  let ctx, on = false;                                  // los sonidos empiezan APAGADOS; el visitante los activa con el botón
  try { on = localStorage.getItem("sfx") === "on"; } catch {}
  const ac = () => ctx || (ctx = new (window.AudioContext || window.webkitAudioContext)());
  function tone(f, t0, dur, type = "sine", vol = .1, slide = 0) {      // una nota sintetizada
    const a = ac(), o = a.createOscillator(), g = a.createGain(), t = a.currentTime + t0;
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(f * slide, t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .01); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur + .02);
  }
  const arp = (notes, step, dur, type, vol) => notes.forEach((f, i) => tone(f, i * step, dur, type, vol));
  const lib = {
    click:   () => tone(520, 0, .08, "triangle", .1, 1.5),
    chip:    () => arp([440, 660], .05, .09, "triangle", .1),
    tick:    () => tone(900, 0, .03, "sine", .035),
    pick:    () => arp([600, 900], .07, .1, "sine", .1),
    start:   () => tone(300, 0, .4, "sawtooth", .045, 3),
    success: () => arp([523, 659, 784, 1047], .08, .28, "triangle", .12),
    unlock:  () => arp([392, 523, 659, 784, 1047], .07, .3, "sine", .11),
    error:   () => { tone(180, 0, .18, "square", .06); tone(140, .14, .25, "square", .06); },
    del:     () => tone(400, 0, .28, "sawtooth", .05, .35)
  };
  return {
    play(n) { if (!on) return; try { if (ac().state === "suspended") ac().resume(); lib[n]?.(); } catch {} },
    get on() { return on; },
    toggle() { on = !on; try { localStorage.setItem("sfx", on ? "on" : "off"); } catch {} if (on) this.play("click"); return on; }
  };
})();

const calm = matchMedia("(prefers-reduced-motion:reduce)").matches;

// Confeti: partículas con gravedad sobre un lienzo que cubre la pantalla
const confettiCv = document.createElement("canvas"); confettiCv.id = "confetti"; document.body.append(confettiCv);
const cctx = confettiCv.getContext("2d"); let bits = [], running = false;
function burst(x, y, n = 70) {
  if (calm) return;
  confettiCv.width = innerWidth; confettiCv.height = innerHeight;
  const cols = ["#5B93FF", "#3DDC84", "#FF8A5C", "#FFD166", "#EAF0F9"];
  for (let i = 0; i < n; i++) {
    const ang = Math.random() * Math.PI * 2, sp = Math.random() * 9 + 3;
    bits.push({ x, y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 5, w: Math.random() * 7 + 4, h: Math.random() * 4 + 3,
      r: Math.random() * 6, vr: (Math.random() - .5) * .4, c: cols[Math.random() * 5 | 0], life: 1 });
  }
  if (!running) { running = true; requestAnimationFrame(step); }
}
function step() {
  cctx.clearRect(0, 0, confettiCv.width, confettiCv.height);
  bits = bits.filter((b) => b.life > 0 && b.y < confettiCv.height + 20);
  for (const b of bits) {
    b.vy += .35; b.vx *= .99; b.x += b.vx; b.y += b.vy; b.r += b.vr; b.life -= .008;
    cctx.save(); cctx.translate(b.x, b.y); cctx.rotate(b.r); cctx.globalAlpha = Math.max(0, b.life);
    cctx.fillStyle = b.c; cctx.fillRect(-b.w / 2, -b.h / 2, b.w, b.h); cctx.restore();
  }
  if (bits.length) requestAnimationFrame(step); else { running = false; cctx.clearRect(0, 0, confettiCv.width, confettiCv.height); }
}

// Al presionar: sonido, onda dentro del botón y anillo en el punto de contacto
document.addEventListener("pointerdown", (e) => {
  const b = e.target.closest(".btn, .chip, .dl, .mini");
  if (b) {
    SFX.play(b.matches(".chip") ? "chip" : b.matches(".dl") ? "" : "click");
    if (!calm) {
      const r = b.getBoundingClientRect(), d = Math.max(r.width, r.height) * 2, rip = document.createElement("span");
      rip.className = "rip"; rip.style.cssText = `width:${d}px;height:${d}px;left:${e.clientX - r.left - d / 2}px;top:${e.clientY - r.top - d / 2}px`;
      b.append(rip); rip.addEventListener("animationend", () => rip.remove());
    }
  }
  if (!calm && !e.target.closest("input, textarea")) {
    const ring = document.createElement("i"); ring.className = "ring"; ring.style.left = e.clientX + "px"; ring.style.top = e.clientY + "px";
    document.body.append(ring); ring.addEventListener("animationend", () => ring.remove());
  }
});
$("grid").addEventListener("pointerover", (e) => {              // tic suave al pasar el mouse por una tarjeta
  if (e.pointerType !== "mouse") return;
  const c = e.target.closest(".card"); if (c && !c.contains(e.relatedTarget)) SFX.play("tick");
});

// Botón para silenciar / activar los sonidos
const sfxBtn = document.createElement("button");
sfxBtn.type = "button"; sfxBtn.className = "sfx"; sfxBtn.setAttribute("aria-label", "Activar o silenciar sonidos");
const paintSfx = () => { sfxBtn.dataset.on = SFX.on; sfxBtn.title = SFX.on ? "Sonidos activados" : "Sonidos silenciados"; };
sfxBtn.addEventListener("click", () => { SFX.toggle(); paintSfx(); });
paintSfx(); document.body.append(sfxBtn);

/* =====================================================================
   MINIJUEGO "ATRAPA LOS ARCHIVOS" (juego.html) — botón abajo a la izquierda
   ===================================================================== */
const gameBtn = document.createElement("button");
gameBtn.type = "button"; gameBtn.className = "gamefab"; gameBtn.textContent = "Jugar"; gameBtn.title = "Jugar: Atrapa los archivos"; gameBtn.setAttribute("aria-label", "Jugar: Atrapa los archivos");
const gameOv = document.createElement("div"); gameOv.className = "gameov"; gameOv.innerHTML = '<iframe title="Atrapa los archivos" allow="autoplay" referrerpolicy="no-referrer"></iframe>';
const gameFrame = gameOv.querySelector("iframe");
function openGame() { SFX.play("pick"); gameFrame.src = "juego.html?v=33"; gameOv.classList.add("on"); document.body.style.overflow = "hidden"; }
function closeGame() { gameOv.classList.remove("on"); gameFrame.src = "about:blank"; document.body.style.overflow = ""; }
gameBtn.addEventListener("click", openGame);
addEventListener("message", (e) => { if (e.origin === location.origin && e.source === gameFrame.contentWindow && e.data === "close-game") closeGame(); });          // el botón ✕ del juego avisa aquí
addEventListener("keydown", (e) => { if (e.key === "Escape" && gameOv.classList.contains("on")) closeGame(); });
document.body.append(gameBtn, gameOv);

/* =====================================================================
   AVISO "DESCARGA COMPLETA" con el logo (baja desde arriba y se oculta solo)
   ===================================================================== */
let notifT;
async function notify(title, body) {
  try {                                            // 1) Notificación real de Android / sistema (si diste permiso)
    if ("Notification" in window && Notification.permission === "granted" && "serviceWorker" in navigator) {
      const reg = await navigator.serviceWorker.ready;
      await reg.showNotification(title, { body, icon: "icon-192.png", badge: "badge-96.png", tag: "descarga", renotify: true, vibrate: [90, 40, 90] });
      return;
    }
  } catch {}
  let n = document.querySelector(".notif");       // 2) Si no hay permiso: aviso dentro de la página
  if (!n) {
    n = document.createElement("div"); n.className = "notif"; n.setAttribute("role", "status");
    n.innerHTML = '<img src="icon-192.png" alt=""><div><b></b><span></span></div><i></i>'; document.body.append(n);
  }
  n.querySelector("b").textContent = title; n.querySelector("span").textContent = body;
  n.classList.remove("show"); void n.offsetWidth; n.classList.add("show");
  clearTimeout(notifT); notifT = setTimeout(() => n.classList.remove("show"), 4600);
}

/* =====================================================================
   NOTIFICACIONES REALES DE ANDROID
   · sw.js las hace posibles (service worker). El permiso se pide UNA vez,
     la primera vez que tocas "Descargar".
   ===================================================================== */
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
function askNotif() {
  if (!("Notification" in window) || !("serviceWorker" in navigator) || Notification.permission !== "default") return;
  try { if (localStorage.getItem("notif_asked")) return; localStorage.setItem("notif_asked", "1"); } catch {}
  Notification.requestPermission();
}

/* =====================================================================
   SEGURIDAD DE LA SESIÓN: cierre automático tras 30 minutos sin actividad
   ===================================================================== */
const IDLE_MS = 15 * 60 * 1000; let lastAct = Date.now();
function logoutIdle() { token = ""; try { sessionStorage.removeItem("gh_token"); } catch {} setAdmin(false); toast("Sesión cerrada por inactividad"); }
function touchIdle(force) {                                // reinicia el temporizador (como mucho cada 3 s para no gastar batería)
  const now = Date.now(); if (!force && now - lastAct < 3000) return; lastAct = now;
  clearTimeout(idleT); if (!isAdmin) return; idleT = setTimeout(logoutIdle, IDLE_MS);
}
["pointerdown", "pointermove", "keydown", "scroll", "touchstart"].forEach((ev) => addEventListener(ev, () => touchIdle(), { passive: true, capture: true }));
document.addEventListener("visibilitychange", () => { if (!document.hidden && isAdmin && Date.now() - lastAct > IDLE_MS) logoutIdle(); });   // si dejaste la pestaña en segundo plano

/* =====================================================================
   RELOJ DE PROGRAMACIÓN (cada 30 s)
   · El público deja de ver lo vencido al instante (sin recargar).
   · Si estás en modo administrador, borra del repositorio lo vencido hace +10 min.
   · Cuando tú no estás, lo borra el robot de GitHub (limpiar-vencidos.yml).
   ===================================================================== */
let purging = false;
async function purgeExpired(grace = 10 * 6e4) {
  const dead = docs.filter((d) => isExpired(d, grace)); if (!isAdmin || purging || !dead.length) return;
  purging = true;
  try {
    const ids = new Set(dead.map((d) => d.id));
    await mutate((l) => l.filter((x) => !ids.has(x.id)), "Eliminar vencidos");
    for (const d of dead) await removeFile(d.path);
    toast(`${dead.length} archivo(s) vencido(s) eliminado(s)`);
  } catch { /* si el robot lo hizo primero, no pasa nada */ } finally { purging = false; }
}
function tick() {
  const sig = docs.filter(visible).map((d) => d.id).join(",");
  if (sig !== lastSig && !document.querySelector(".dl.busy")) render();
  document.querySelectorAll("[data-exp]").forEach((el) => { const ms = Date.parse(el.dataset.exp) - Date.now(); el.textContent = ms > 0 ? "Se elimina en " + fmtLeft(ms) : "Vencido"; });
  purgeExpired();
}
setInterval(tick, 3e4);

/* =====================================================================
   DESCARGA PROTEGIDA: ventana de usuario y contraseña
   ===================================================================== */
function askUnlock(d) {
  return new Promise((resolve) => {
    const dlg = $("unlockDlg"), f = $("unlockForm"); let settled = false;
    hidePw(); $("unlockErr").hidden = true; $("unlockName").textContent = d.title; f.reset();
    const done = (v) => { if (settled) return; settled = true; f.onsubmit = null; if (dlg.open) dlg.close(); resolve(v); };
    dlg.onclose = () => done(null); $("unlockCancel").onclick = () => done(null);
    f.onsubmit = async (e) => {
      e.preventDefault(); const go = $("unlockGo"); go.disabled = true; go.classList.add("busy"); go.textContent = "Verificando…";
      try {
        const key = await deriveKey($("unlockUser").value, $("unlockPass").value, unb64(d.lock.s), d.lock.n);
        await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(d.lock.ci) }, key, unb64(d.lock.c)); done(key);
      } catch { $("unlockErr").hidden = false; f.classList.remove("shake"); void f.offsetWidth; f.classList.add("shake"); SFX.play("error"); }
      go.disabled = false; go.classList.remove("busy"); go.textContent = "Descargar";
    };
    dlg.showModal();
  });
}

/* =====================================================================
   OJITO PARA VER LA CONTRASEÑA
   ===================================================================== */
function hidePw() { document.querySelectorAll(".eye").forEach((b) => { const i = $(b.dataset.eye); if (i) i.type = "password"; b.classList.remove("on"); b.setAttribute("aria-label", "Mostrar"); }); }
document.addEventListener("click", (e) => {
  const b = e.target.closest(".eye"); if (!b) return;
  const i = $(b.dataset.eye), show = i.type === "password"; i.type = show ? "text" : "password"; b.classList.toggle("on", show); b.setAttribute("aria-label", show ? "Ocultar" : "Mostrar"); i.focus();
});

/* =====================================================================
   COMPARTIR: copiar enlace directo y resaltar la tarjeta al abrirlo (#d-id)
   ===================================================================== */
async function copyLink(d) {
  const u = shareUrl(d, "link");
  try { await navigator.clipboard.writeText(u); }
  catch { const t = document.createElement("textarea"); t.value = u; t.setAttribute("readonly", ""); document.body.append(t); t.select(); try { document.execCommand("copy"); } catch {} t.remove(); }
  toast("Enlace copiado"); SFX.play("pick");
}
function spot() {
  const m = /^#d-([\w-]{1,64})$/.exec(location.hash); if (!m) return false;
  const el = document.querySelector(`[data-card="${m[1]}"]`); if (!el) return false;
  el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center" }); el.classList.add("spot"); setTimeout(() => el.classList.remove("spot"), 2600);
  const dd = docs.find((x) => x.id === m[1]); if (dd) track("/doc/" + dd.id, dd.title);
  return true;
}
addEventListener("hashchange", () => { if (!spot() && /^#d-/.test(location.hash)) toast("Ese archivo ya no está disponible"); });

/* =====================================================================
   VISTA PREVIA (todo ocurre en tu teléfono): imágenes, audio, video y texto de Word/Excel/PowerPoint
   ===================================================================== */
const MIMES = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", mp3: "audio/mpeg", mp4: "video/mp4" };
let viewUrl = "";
const vmsg = (t) => { const p = document.createElement("p"); p.className = "vmsg"; p.textContent = t; return p; };
function closeView() { const dlg = $("viewDlg"); if (dlg.open) dlg.close(); $("viewBody").replaceChildren(); if (viewUrl) { URL.revokeObjectURL(viewUrl); viewUrl = ""; } }
$("viewX").addEventListener("click", closeView); $("viewDlg").addEventListener("close", closeView);

async function openPreview(d) {
  let key = null; if (d.lock) { key = await askUnlock(d); if (!key) return; }
  const dlg = $("viewDlg"), body = $("viewBody"); closeView(); $("viewTitle").textContent = d.title; body.append(vmsg("Cargando vista previa…")); dlg.showModal();
  try {
    const res = await fetch(RAW + encodeURI(d.path)); if (!res.ok) throw new Error("red");
    let buf = await res.arrayBuffer(); if (key) buf = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(d.lock.i) }, key, buf);
    let node;
    if (MIMES[d.ext]) {
      viewUrl = URL.createObjectURL(new Blob([buf], { type: MIMES[d.ext] }));
      node = document.createElement(d.ext === "mp3" ? "audio" : d.ext === "mp4" ? "video" : "img");
      if (node.tagName === "IMG") node.alt = d.title; else { node.controls = true; node.preload = "metadata"; if (node.tagName === "VIDEO") node.playsInline = true; }
      node.src = viewUrl;
    } else if (["docx", "xlsx", "pptx"].includes(d.ext)) node = (await officePreview(d.ext, buf)) || vmsg("Este documento no tiene texto para mostrar.");
    else node = vmsg("Los formatos antiguos (.doc, .xls, .ppt) no tienen vista previa. Puedes descargarlo.");
    body.replaceChildren(node); track("/vista/" + d.id, d.title, true);
  } catch { body.replaceChildren(vmsg("No se pudo cargar la vista previa.")); }
}

/* =====================================================================
   PIE DE PÁGINA
   ===================================================================== */
{
  const a = $("ftOwner"); a.href = "https://github.com/" + encodeURIComponent(CONFIG.owner); a.textContent = "@" + CONFIG.owner;
  $("ftYear").textContent = new Date().getFullYear();
  if (matchMedia("(min-width:900px)").matches) document.querySelectorAll(".foot details").forEach((x) => { x.open = true; });
}

/* =====================================================================
   REGISTRO DE VISITAS (opcional): conteo anónimo con GoatCounter, SIN scripts de terceros
   · Solo se envía una imagen de 1 píxel con: página, tamaño de pantalla y de dónde llegó la persona.
   · GoatCounter deduce dispositivo, navegador y país aproximado. No hay cookies ni se identifica a nadie.
   · No cuenta tus visitas como administrador ni a quien tenga activado "No rastrear".
   · Desactivado mientras CONFIG.stats esté vacío.
   ===================================================================== */
const STATS_ON = /^[a-z0-9-]{2,40}$/.test(CONFIG.stats);
function refSource() {                                    // de dónde llegó: etiqueta del enlace compartido o la página anterior
  const tag = { wa: "WhatsApp", mail: "Correo", link: "Enlace copiado" }[new URLSearchParams(location.search).get("s")];
  return tag || document.referrer || "";
}
function track(path, title, event) {
  if (!STATS_ON || isAdmin || token || hadSession || navigator.doNotTrack === "1") return;
  try { if (localStorage.getItem("no_stats")) return; } catch {}                // este dispositivo ya entró como administrador
  const q = new URLSearchParams({ p: path, t: title || document.title, s: `${screen.width},${screen.height},${window.devicePixelRatio || 1}`, r: refSource(), rnd: Math.random().toString(36).slice(2) });
  if (event) q.set("e", "true");
  new Image().src = `https://${CONFIG.stats}.goatcounter.com/count?${q}`;
}
setTimeout(() => { track(location.pathname, document.title); if (location.search) history.replaceState(null, "", location.pathname + location.hash); }, 1500);
if (STATS_ON) {
  $("ftPriv1").textContent = "No hay cuentas ni cookies de seguimiento. En tu dispositivo solo se guardan preferencias como el sonido o tu récord del juego.";
  $("ftStats").hidden = false;
}

/* =====================================================================
   ESTADÍSTICAS DEL ADMINISTRADOR (gráficos SVG sin librerías)
   ===================================================================== */
const SVGNS = "http://www.w3.org/2000/svg";
const sv = (tag, attrs = {}, text) => { const e = document.createElementNS(SVGNS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (text != null) e.textContent = text; return e; };
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const KINDS = [["word", "Word"], ["excel", "Excel"], ["ppt", "PowerPoint"], ["video", "Video"], ["audio", "Audio"], ["img", "Imágenes"]];

function barRows(rows, total, cls) {                      // una fila = texto arriba + barra proporcional abajo
  const W = 360, H = 40, svg = sv("svg", { viewBox: `0 0 ${W} ${rows.length * H}`, role: "img", "aria-label": "Gráfico de barras" });
  rows.forEach((r, i) => {
    const y = i * H, pct = total ? r.size / total * 100 : 0;
    svg.append(sv("text", { x: 0, y: y + 13, class: "sv-t" }, r.n == null ? r.l : `${r.l} · ${r.n} archivo${r.n === 1 ? "" : "s"}`));
    svg.append(sv("text", { x: W, y: y + 13, class: "sv-m", "text-anchor": "end" }, `${pct < 1 && pct > 0 ? "<1" : Math.round(pct)}% · ${fmtSize(r.size)}`));
    svg.append(sv("rect", { x: 0, y: y + 20, width: W, height: 10, rx: 5, class: "bar-track" }));
    if (pct > 0) svg.append(sv("rect", { x: 0, y: y + 20, width: Math.max(8, W * pct / 100), height: 10, rx: 5, class: "bar-fill " + (r.cls || "bar-" + r.k) }));
  });
  return svg;
}
function openStats() {
  const body = $("statsBody"); body.replaceChildren();
  const now = Date.now(), total = docs.reduce((s, d) => s + d.size, 0);
  const soon = docs.filter((d) => d.expiresAt && !isExpired(d) && Date.parse(d.expiresAt) - now <= 6048e5).length;
  const expired = docs.filter((d) => isExpired(d)).length, locked = docs.filter((d) => d.lock).length, sched = docs.filter(isScheduled).length;
  const tiles = el("div", "stiles");
  for (const [v, l] of [[docs.length, "Archivos"], [fmtSize(total), "Espacio usado"], [soon, "Vencen esta semana"], [locked, "Con contraseña"]]) { const t = el("div", "stile"); t.append(el("b", "", String(v)), el("span", "", l)); tiles.append(t); }
  body.append(tiles);
  if (expired || sched) body.append(el("p", "vmsg", `${expired} vencido${expired === 1 ? "" : "s"} por borrar · ${sched} programado${sched === 1 ? "" : "s"} para publicarse`));

  const space = el("div", "schart"); space.append(el("h3", "", "Espacio por tipo de archivo"));
  const rows = KINDS.map(([k, l]) => { const f = docs.filter((d) => d.type === k); return { k, l, n: f.length, size: f.reduce((s, d) => s + d.size, 0) }; }).filter((r) => r.n).sort((a, b) => b.size - a.size);
  space.append(rows.length ? barRows(rows, total) : el("p", "", "Aún no hay archivos publicados."));
  body.append(space);

  const cap = el("div", "schart"); cap.append(el("h3", "", "Uso del espacio recomendado (1 GB)"));
  const capRows = [{ l: "Archivos publicados", n: docs.length, size: total, cls: "bar-gb" }];
  if (repoKB) capRows.push({ l: "Repositorio real (con historial)", n: null, size: repoKB * 1024, cls: "bar-gb" });
  cap.append(barRows(capRows, 1073741824), el("p", "", !repoKB ? "No incluye el historial de Git. Entra como administrador para ver el tamaño real." : repoKB * 1024 > 7e8 ? "El repositorio ya pasa del 70% del tamaño recomendado: conviene compactar el historial (mira SEGURIDAD.md)." : "El tamaño real incluye el historial: lo que borras o reemplazas sigue ocupando espacio hasta que se compacta."));
  body.append(cap);

  const vis = el("div", "schart"); vis.append(el("h3", "", "Visitas y dispositivos"));
  if (!STATS_ON) {
    vis.append(el("p", "", "Aún no está activado. Para saber cuántas personas entran, desde qué dispositivo y de dónde llegan:"));
    const ol = el("ol"); for (const t of ["Crea una cuenta gratis en goatcounter.com y elige un código (por ejemplo, minegocio).", "En config.js escribe ese código en stats: \"minegocio\".", "Sube config.js de nuevo. Listo: empieza a contar."]) ol.append(el("li", "", t));
    const a = el("a", "btn primary", "Crear cuenta en GoatCounter"); a.href = "https://www.goatcounter.com"; a.target = "_blank"; a.rel = "noopener noreferrer"; vis.append(ol, a);
  } else {
    const n = el("p", "bigv", "…"); vis.append(n, el("p", "", "Visitas totales. En tu panel ves el detalle por dispositivo (celular, tablet, computadora), navegador, país y origen (WhatsApp, correo, buscadores, enlace directo), y qué archivos abren y descargan."));
    const a = el("a", "btn primary", "Abrir panel de visitas"); a.href = `https://${CONFIG.stats}.goatcounter.com`; a.target = "_blank"; a.rel = "noopener noreferrer"; vis.append(a);
    fetch(`https://${CONFIG.stats}.goatcounter.com/counter/TOTAL.json`).then((r) => r.ok ? r.json() : Promise.reject()).then((d) => { n.textContent = String(d.count); }).catch(() => { n.textContent = "—"; });
  }
  body.append(vis);
  $("statsDlg").showModal();
}
$("statsX").addEventListener("click", () => $("statsDlg").close());

/* =====================================================================
   CATEGORÍAS (lista de sugerencias al publicar) y CONTACTO
   ===================================================================== */
function fillCats() {
  $("catList").replaceChildren(...[...new Set(docs.map((d) => d.category).filter(Boolean))].sort().map((c) => { const o = document.createElement("option"); o.value = c; return o; }));
}
$("catChips").addEventListener("click", (e) => { const b = e.target.closest(".chip"); if (!b) return; catFilter = b.dataset.c; enter = true; render(); });
{
  const wa = /^\d{8,15}$/.test(CONFIG.whatsapp || "") ? CONFIG.whatsapp : "";
  const mail = /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']{2,}$/.test(CONFIG.email || "") ? CONFIG.email : "";
  const about = cleanText(CONFIG.about || "", 240);
  if (wa || mail || about) {                              // la sección solo aparece si llenaste algo en config.js
    $("contact").hidden = false; $("ctAbout").textContent = about || "¿No encuentras lo que buscas? Escríbeme.";
    if (wa) { const a = $("ctWa"); a.hidden = false; a.href = `https://wa.me/${wa}?text=${encodeURIComponent("Hola, me gustaría pedir un documento: ")}`; a.addEventListener("click", () => track("/contacto/whatsapp", "Contacto por WhatsApp", true)); }
    if (mail) { const a = $("ctMail"); a.hidden = false; a.href = `mailto:${mail}?subject=${encodeURIComponent("Pedido de documento")}`; a.addEventListener("click", () => track("/contacto/correo", "Contacto por correo", true)); }
  }
}

startBg();                                  // fondo animado (se queda quieto con "reducir movimiento")

/* =====================================================================
   CONTRASEÑAS DE ARCHIVOS PROTEGIDOS: ver / cambiar (solo administrador)
   · Si marcas "Recordarla en este teléfono", usuario y contraseña quedan guardados AQUÍ (sin cifrar) para que puedas verlos.
   · Nunca se suben a GitHub. En otro teléfono, o sin copia guardada, solo se puede CAMBIAR (escribiendo la actual
     o volviendo a elegir el archivo original); no se puede ver, porque el archivo cifrado no la contiene.
   ===================================================================== */
const LOCKKEY = "lock_vault";
const vaultAll = () => { try { return JSON.parse(localStorage.getItem(LOCKKEY) || "{}") || {}; } catch { return {}; } };
const vaultGet = (id) => { const v = vaultAll()[id]; return v && typeof v.u === "string" && typeof v.p === "string" ? v : null; };
const vaultSet = (id, u, p) => { try { const a = vaultAll(); a[id] = { u, p }; localStorage.setItem(LOCKKEY, JSON.stringify(a)); } catch {} };
const vaultDel = (id) => { try { const a = vaultAll(); delete a[id]; localStorage.setItem(LOCKKEY, JSON.stringify(a)); } catch {} };
function setupLockUI(d) {
  const locked = !!(d && d.lock), v = locked ? vaultGet(d.id) : null;
  $("lockedInfo").hidden = !locked; $("savedBox").hidden = !v; $("oldBox").hidden = !locked || !!v;
  $("lockOnRow").querySelector("span").textContent = locked ? "Cambiar usuario y contraseña" : "Pedir usuario y contraseña para descargar";
  $("lockedNote").textContent = v ? "Esta es la que guardaste en este teléfono." : "No está guardada en este teléfono. Si la recuerdas, escríbela abajo para poder cambiarla; si no, vuelve a elegir el archivo original (pestaña 1) y ponle una nueva.";
  $("savedUser").value = v ? v.u : ""; $("savedPass").value = v ? v.p : "";
}
$("forgetBtn").addEventListener("click", () => { if (!editing) return; vaultDel(editing.id); setupLockUI(editing); hidePw(); toast("Borrada de este teléfono"); });

/* ===== Efectos extra (v29): vibración suave, volver arriba y aparición al bajar ===== */
document.addEventListener("pointerdown", (e) => {             // vibración corta al tocar botones (si el sonido está activo)
  if (navigator.vibrate && SFX.on && e.target.closest && e.target.closest(".btn,.chip,.dl,.mini,.sfx,.gamefab,.totop")) navigator.vibrate(8);
}, { passive: true });
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
addEventListener("scroll", () => $("toTop").classList.toggle("show", scrollY > 700), { passive: true });
$("toTop").addEventListener("click", () => { SFX.play("pick"); scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" }); });
if ("IntersectionObserver" in window && !reduceMotion) {
  const io = new IntersectionObserver((en) => en.forEach((x) => { if (x.isIntersecting) { x.target.classList.add("in-view"); io.unobserve(x.target); } }), { threshold: 0.12 });
  document.querySelectorAll("#contact, footer").forEach((el) => { el.classList.add("reveal"); io.observe(el); });
}

/* ===== v32: barra de progreso al bajar y foco de luz que sigue al mouse (solo PC) ===== */
const scrollBar = document.createElement("div"); scrollBar.className = "scrollprog"; document.body.append(scrollBar);
const paintScroll = () => { const h = document.documentElement.scrollHeight - innerHeight; scrollBar.style.setProperty("--p", h > 0 ? Math.min(1, scrollY / h).toFixed(3) : 0); };
addEventListener("scroll", paintScroll, { passive: true }); addEventListener("resize", paintScroll); paintScroll();
if (matchMedia("(hover:hover) and (pointer:fine)").matches) $("grid").addEventListener("pointermove", (e) => {
  const c = e.target.closest && e.target.closest(".card"); if (!c) return; const r = c.getBoundingClientRect();
  c.style.setProperty("--mx", (e.clientX - r.left) + "px"); c.style.setProperty("--my", (e.clientY - r.top) + "px");
}, { passive: true });
