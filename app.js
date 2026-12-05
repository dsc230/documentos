/* =====================================================================
   BIBLIOTECA DE DOCUMENTOS — Vanilla JS, SIN Firebase
   Los archivos se guardan en tu repositorio público de GitHub
   (carpeta files/) y la lista en data/documents.json.
   ===================================================================== */

/* ╔══════════════════════════════════════════════════════════════════╗
   ║  👇👇👇  CAMBIA ESTOS 3 DATOS (tu usuario y tu repositorio)  👇👇👇 ║
   ╚══════════════════════════════════════════════════════════════════╝ */
const CONFIG = {
  owner:  "dsc230",
  repo:   "documentos",
  branch: "main",
  stats:  "ofidocsx1"     // (opcional) tu código de GoatCounter para contar visitas anónimas; pasos en el panel Estadísticas
};
/* ╔══════════════════════════════════════════════════════════════════╗
   ║  👆👆👆                      FIN                      👆👆👆       ║
   ╚══════════════════════════════════════════════════════════════════╝ */

const MANIFEST = "data/documents.json";
const b64 = (u8) => btoa(String.fromCharCode(...u8)), unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
async function deriveKey(user, pass, salt, iter) {
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(user.trim().toLowerCase().normalize("NFC") + "\u0000" + pass), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", salt, iterations: iter, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
async function encryptFile(file, user, pass) {
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12)), ci = crypto.getRandomValues(new Uint8Array(12)), n = 250000;
  const key = await deriveKey(user, pass, salt, n);
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, await file.arrayBuffer());
  const chk = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: ci }, key, new TextEncoder().encode("ok")));     // para verificar la contraseña sin bajar el archivo
  return { file: new File([ct], file.name + ".enc"), lock: { s: b64(salt), i: b64(iv), n, c: b64(chk), ci: b64(ci) } };
}
const OKEXT = ["docx", "doc", "xlsx", "xls", "pptx", "ppt", "mp3", "jpg", "jpeg", "png", "mp4"];   // SVG NO se permite a propósito (puede llevar scripts)            // lista blanca de formatos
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
    fileName: cleanText(d.fileName ?? path.split("/").pop(), 120).replace(/[\/\\]/g, "_"), lock: validLock(d.lock), size: Math.max(0, Number(d.size) || 0), updatedAt: isNaN(when) ? new Date().toISOString() : when.toISOString(), publishAt: isoOrNull(d.publishAt), expiresAt: isoOrNull(d.expiresAt) };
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
  mp4:  { key: "video", label: "Video",      icon: "play" }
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
  const t = $("toast"); t.textContent = msg;
  if (action) {
    const b = document.createElement("button"); b.type = "button"; b.className = "toast-act"; b.textContent = action.label;
    b.onclick = () => { t.classList.remove("show"); action.fn(); }; t.append(b);
  }
  t.classList.add("show");
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("show"), action ? 9000 : 3200);
}
const toB64 = (str) => btoa(String.fromCharCode(...new TextEncoder().encode(str)));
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
let docs = [], filter = "all", term = "", editing = null, picked = null, enter = true, freshId = null;
try { localStorage.removeItem("gh_token"); localStorage.removeItem("vault_v1"); } catch {}      // limpieza: borra copias antiguas del token que versiones anteriores guardaban en este navegador
let token = ""; try { token = sessionStorage.getItem("gh_token") || ""; } catch {}
const hadSession = !!token;                  // si ya había sesión de administrador al abrir, esa visita no se cuenta   // tu "llave": solo dura mientras la pestaña esté abierta
var idleT;
let isAdmin = false, lastSig = "", sortBy = "new";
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
async function putFile(path, file) {
  await gh(path, { method: "PUT", body: { message: "Subir " + file.name, content: await fileToB64(file), branch: CONFIG.branch } });
}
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
document.addEventListener("visibilitychange", () => { if (!document.hidden && !picked) load(); });

/* ---------- Dibujar tarjetas ---------- */
const GLYPH = {
  note: '<path d="M26 62V38l18-4v22" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round"/><circle cx="22" cy="62" r="5" fill="#fff"/><circle cx="40" cy="56" r="5" fill="#fff"/>',
  pic: '<circle cx="42" cy="40" r="4.5" fill="#fff"/><path d="M16 64l12-16 8 10 6-7 10 13z" fill="#fff"/>',
  play: '<path d="M26 40v22l20-11z" fill="#fff"/>'
};
const sheetIcon = (t) => `<svg viewBox="0 0 64 78" fill="none" aria-hidden="true">
  <path d="M6 4h34l18 18v52H6z" fill="currentColor"/><path d="M40 4v18h18" fill="#fff" opacity=".35"/>
  ${t.icon ? GLYPH[t.icon] : `<text x="32" y="60" text-anchor="middle" font-size="30" font-weight="800" fill="#fff" font-family="sans-serif">${t.letter}</text>`}</svg>`;

const shareUrl = (d, s = "") => `${location.origin}${location.pathname}${s ? "?s=" + s : ""}#d-${d.id}`;      // ?s= dice por dónde se compartió (wa, mail, link)
function shareRow(d) {                                    // Ver · Enlace · WhatsApp · Correo
  const id = esc(d.id), uw = shareUrl(d, "wa"), um = shareUrl(d, "mail");
  return `<div class="share">
    <button class="mini" type="button" data-act="view" data-id="${id}" aria-label="Vista previa">Ver</button>
    <button class="mini" type="button" data-act="copy" data-id="${id}" aria-label="Copiar enlace">Enlace</button>
    <a class="mini wa" href="https://wa.me/?text=${encodeURIComponent(d.title + " — " + uw)}" target="_blank" rel="noopener noreferrer">WhatsApp</a>
    <a class="mini mail" href="mailto:?subject=${encodeURIComponent(d.title)}&amp;body=${encodeURIComponent("Te comparto este archivo: " + um)}">Correo</a></div>`;
}
function render() {
  const list = docs.filter((d) => visible(d) && (filter === "all" || d.type === filter) &&
    norm(`${d.title} ${d.description} ${d.fileName} ${d.ext}`).includes(term));
  list.sort(SORTS[sortBy]);
  $("count").textContent = list.length ? `${list.length} documento${list.length > 1 ? "s" : ""}` : "";
  $("empty").hidden = list.length > 0;
  $("empty").textContent = !configured ? "Falta poner tu usuario y repositorio en app.js."
    : docs.length ? "No hay resultados. Prueba con otra búsqueda o filtro." : "Aún no hay documentos publicados.";

  const anim = enter; enter = false;   // la animación de entrada solo corre al cargar o cambiar de filtro
  $("grid").innerHTML = list.map((d, i) => {
    const t = TYPES[d.ext] || TYPES.docx;
    return `<article class="card ${t.key}${anim ? " in" : ""}${d.id === freshId ? " fresh" : ""}" data-card="${esc(d.id)}">
      <div class="thumb">${sheetIcon(t)}<span class="badge">${t.label} .${esc(d.ext)}</span>${Date.now() - new Date(d.updatedAt) < 6048e5 ? '<span class="tag">Nuevo</span>' : ""}</div>
      <div class="body">
        <h3>${esc(d.title)}</h3><p>${esc(d.description)}</p>
        <div class="meta"><span>Actualizado ${fmtDate(new Date(d.updatedAt))}</span><span>${fmtSize(d.size)}</span>${d.lock ? '<span class="sch lockc">Con contraseña</span>' : ""}${schedChips(d)}</div>
        <a class="dl" href="${RAW + encodeURI(d.path)}" download="${esc(d.fileName)}" rel="noopener"><span class="fill"></span><span class="walk"></span><span class="lbl">Descargar</span></a>
        ${shareRow(d)}
        ${isAdmin ? `<div class="adm">
          <button class="btn ghost" data-act="edit" data-id="${esc(d.id)}" type="button">Editar / reemplazar</button>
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
  isAdmin = on; touchIdle();
  $("adminPanel").hidden = !on;
  $("adminBtn").textContent = on ? "Salir del modo administrador" : "Modo administrador";
  if (!on) resetForm();
  render();
}
// Comprueba que el token realmente puede escribir en tu repositorio
let tokenWhy = "";
async function verifyToken() {
  try {
    const r = await fetch(`https://api.github.com/repos/${CONFIG.owner}/${CONFIG.repo}`, { headers: { Authorization: `Bearer ${token}` } });
    if (r.status === 401) { tokenWhy = "Token incorrecto o vencido. Crea uno nuevo en GitHub."; return false; }
    if (!r.ok) { tokenWhy = "Este token no tiene acceso al repositorio " + CONFIG.repo + ". Al crearlo elige ese repositorio."; return false; }
    if ((await r.json()).permissions?.push !== true) { tokenWhy = "El token no puede escribir. Activa Contents: Read and write."; return false; }
    return true;
  } catch { tokenWhy = "No hay conexión con GitHub. Revisa tu internet."; return false; }
}
$("adminBtn").addEventListener("click", () => {
  if (!configured) return toast("Primero configura tu usuario y repositorio en app.js");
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
    case "mp4": return b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70;         // "ftyp"
    default: return false;
  }
}
async function setFile(file) {
  if (!file) return;
  if (!OKEXT.includes(ext(file.name))) return toast("Formatos permitidos: Word, Excel, PowerPoint, .jpg, .png, .mp3 y .mp4");
  if (file.size > 30 * 1048576) return toast("El archivo supera 30 MB. Comprímelo antes de subirlo.");
  if (!(await sniff(file))) { picked = null; $("file").value = ""; return toast("El contenido no coincide con su extensión. Archivo rechazado."); }
  picked = file;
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
  editing = null; picked = null; $("docForm").reset(); syncSched(); $("bar").hidden = true;
  $("dropText").textContent = "Arrastra aquí tu archivo o toca para elegirlo";
  $("formTitle").textContent = "Publicar un documento"; $("saveBtn").textContent = "Publicar";
  $("saveBtn").disabled = false; $("saveBtn").classList.remove("busy"); $("lockBox").hidden = true; hidePw(); showTab(0); closePub(); $("drop").classList.remove("picked");
}
$("cancelBtn").addEventListener("click", resetForm); $("pubX").addEventListener("click", resetForm);
$("pubDlg").addEventListener("cancel", (e) => { e.preventDefault(); resetForm(); });
function showTab(n) { document.querySelectorAll(".tab").forEach((b) => b.classList.toggle("on", +b.dataset.tab === n)); document.querySelectorAll(".pane").forEach((p) => p.classList.toggle("on", +p.dataset.pane === n)); }
document.querySelectorAll(".tab").forEach((b) => b.addEventListener("click", () => showTab(+b.dataset.tab)));
const openPub = () => { if (!$("pubDlg").open) $("pubDlg").showModal(); }, closePub = () => { if ($("pubDlg").open) $("pubDlg").close(); };
$("lockOn").addEventListener("change", () => { $("lockBox").hidden = !$("lockOn").checked; });
$("btnNew").addEventListener("click", () => { resetForm(); openPub(); });
$("btnOut").addEventListener("click", () => $("adminBtn").click());
$("btnStats").addEventListener("click", () => openStats());
$("btnClean").addEventListener("click", () => { if (!docs.some((d) => isExpired(d))) return toast("No hay archivos vencidos"); purgeExpired(0); });

/* ---------- Publicar o guardar cambios ---------- */
$("docForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const title = cleanText($("title").value.trim(), 90), description = cleanText($("desc").value.trim(), 300);
  if (!editing && !picked) { showTab(0); return toast("Elige un archivo para publicar"); }
  if (!title) { showTab(1); return toast("Escribe un título"); }
  const sc = readSched(); if (sc.err) { showTab(2); return toast(sc.err); }
  const lockOn = $("lockOn").checked, lu = $("lockUser").value.trim(), lp = $("lockPass").value;
  if (lockOn && !picked && !editing) { showTab(2); return toast("Elige primero el archivo que quieres proteger"); }
  if (lockOn && !picked && editing && editing.lock) { showTab(2); return toast("Este archivo ya está protegido. Para cambiar usuario o contraseña, vuelve a elegir el archivo."); }
  if (lockOn && (lu.length < 3 || lp.length < 8)) { showTab(2); return toast("Usuario de mínimo 3 letras y contraseña de mínimo 8 caracteres"); }
  $("saveBtn").classList.add("busy"); $("saveBtn").textContent = picked ? "Subiendo…" : "Guardando…";
  $("saveBtn").disabled = true; $("bar").removeAttribute("value"); $("bar").hidden = false; // barra indeterminada
  try {
    const patch = { title, description, updatedAt: new Date().toISOString(), publishAt: sc.pub ? sc.pub.toISOString() : null, expiresAt: sc.exp ? sc.exp.toISOString() : null };
    if (picked) {                                   // archivo nuevo (publicar o reemplazar)
      const e2 = ext(picked.name);
      let up = picked, lock = null;
      if (lockOn) { $("saveBtn").textContent = "Cifrando…"; const enc = await encryptFile(picked, lu, lp); up = enc.file; lock = enc.lock; $("saveBtn").textContent = "Subiendo…"; }
      const path = `files/${Date.now()}_${picked.name.replace(/[^\w.\-]/g, "_").slice(-100)}${lock ? ".enc" : ""}`;
      await putFile(path, up);
      Object.assign(patch, { path, fileName: picked.name, size: picked.size, ext: e2, type: TYPES[e2].key, lock });
    } else if (editing && !editing.lock && lockOn) {          // proteger un archivo ya publicado: se baja, se cifra aquí y se sube de nuevo
      $("saveBtn").textContent = "Protegiendo…";
      const res = await fetch(RAW + encodeURI(editing.path), { cache: "no-store" }); if (!res.ok) throw new Error("No se pudo leer el archivo actual");
      const enc = await encryptFile(new File([await res.arrayBuffer()], editing.fileName), lu, lp);
      const path = `files/${Date.now()}_${editing.fileName.replace(/[^\w.\-]/g, "_").slice(-100)}.enc`;
      await putFile(path, enc.file); Object.assign(patch, { path, lock: enc.lock });
    }
    if (editing) {
      await mutate((l) => l.map((d) => d.id === editing.id ? { ...d, ...patch } : d), "Actualizar " + title);
      if (patch.path) await removeFile(editing.path);   // borra el archivo anterior
      toast("Cambios guardados");
    } else {
      const nd = { id: crypto.randomUUID(), ...patch };
      freshId = nd.id; setTimeout(() => (freshId = null), 2500);
      await mutate((l) => [nd, ...l], "Publicar " + title);
      toast("Publicado", { label: "Eliminar", fn: () => del(nd) }); SFX.play("success"); burst(innerWidth / 2, innerHeight / 2.5, 100);
    }
    resetForm();
  } catch (err) {
    console.error(err); toast("Error al guardar. Revisa que tu token tenga permiso Contents: Read and write.");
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
  if (b.dataset.act === "edit") {
    resetForm(); editing = d;
    $("title").value = d.title; $("desc").value = d.description; fillSched(d);
    $("dropText").textContent = "Toca para reemplazar el archivo (opcional)";
    $("formTitle").textContent = "Editar: " + d.title; $("saveBtn").textContent = "Guardar cambios";
    openPub();
  } else del(d);
});

async function del(d) {
  if (!confirm(`¿Eliminar "${d.title}"? Esta acción no se puede deshacer.`)) return;
  const card = document.querySelector(`[data-card="${d.id}"]`);
  if (card) { card.classList.add("out"); await new Promise((r) => setTimeout(r, 320)); }
  try {
    await mutate((l) => l.filter((x) => x.id !== d.id), "Eliminar " + d.title);
    await removeFile(d.path); toast("Eliminado"); SFX.play("del");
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
   · Límite recomendado por archivo: 50 MB.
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
const SAYS = { ppt: "Descargando tu presentación…", word: "Escribiendo tu documento…", excel: "Calculando tu hoja de cálculo…", audio: "Descargando tu audio…", img: "Revelando tu imagen…", video: "Cargando tu video…" };

$("grid").addEventListener("click", async (e) => {
  const a = e.target.closest(".dl"); if (!a) return;
  e.preventDefault();
  if (a.classList.contains("busy")) return;
  const doc = docs.find((x) => x.id === a.closest(".card").dataset.card); let key = null;
  if (doc && doc.lock) { if (!$("unlockDlg")) return toast("Actualiza index.html para usar descargas protegidas"); key = await askUnlock(doc); if (!key) return; }
  askNotif();
  const lbl = a.querySelector(".lbl"), fill = a.querySelector(".fill"), card = a.closest(".card"), t0 = Date.now();
  const kind = ["excel", "word", "audio", "img", "video"].find((k) => card.classList.contains(k)) || "ppt";
  let real = 8, shown = 8; const MIN = 2600;      // el personaje tarda al menos 2.6 s en cruzar, aunque el archivo baje al instante
  const prog = (p) => { shown = p; fill.style.width = p + "%"; a.style.setProperty("--p", p / 100); };
  a.querySelector(".walk").innerHTML = CHARS[kind];
  SFX.play("start"); a.classList.add("busy"); lbl.textContent = SAYS[kind]; prog(8);
  const timer = setInterval(() => prog(Math.max(shown, Math.min(real, 8 + Math.min(1, (Date.now() - t0) / MIN) * 92))), 70);
  try {
    const res = await fetch(a.href); if (!res.ok) throw new Error(res.status);
    const total = +res.headers.get("content-length") || 0, rd = res.body.getReader(), parts = []; let got = 0;
    for (;;) {
      const { done, value } = await rd.read(); if (done) break;
      parts.push(value); got += value.length;
      real = total ? Math.max(8, got / total * 100) : Math.min(90, 8 + got / 5e4);
    }
    real = 100; while (shown < 100) await new Promise((r) => setTimeout(r, 70));
    clearInterval(timer);
    let blob = new Blob(parts);
    if (key) blob = new Blob([await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(doc.lock.i) }, key, await blob.arrayBuffer())]);
    const url = URL.createObjectURL(blob), s = document.createElement("a");
    s.href = url; s.download = a.getAttribute("download"); document.body.append(s); s.click(); s.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    a.classList.add("done"); lbl.textContent = "¡Descargado!"; if (doc) track("/descarga/" + doc.id, doc.title, true);
    SFX.play("success"); const rc = a.getBoundingClientRect(); burst(rc.left + rc.width / 2, rc.top + 10, 80);
    notify("Descarga completa", a.getAttribute("download"));
  } catch { clearInterval(timer); if (key) toast("No se pudo abrir el archivo protegido"); else if (a.href.startsWith(RAW)) window.open(a.href, "_blank", "noopener,noreferrer"); }      // si algo falla, abre el archivo de forma normal
  setTimeout(() => { a.classList.remove("busy", "done"); lbl.textContent = "Descargar"; prog(0); }, 1900);
});

/* =====================================================================
   SONIDOS Y EFECTOS AL PRESIONAR
   Los sonidos se generan con Web Audio (no hay archivos de audio) y
   todo vive en estos 3 archivos, listo para GitHub Pages.
   ===================================================================== */
const SFX = (() => {
  let ctx, on = true;
  try { on = localStorage.getItem("sfx") !== "off"; } catch {}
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
gameBtn.type = "button"; gameBtn.className = "gamefab"; gameBtn.textContent = "Jugar"; gameBtn.setAttribute("aria-label", "Jugar: Atrapa los archivos");
const gameOv = document.createElement("div"); gameOv.className = "gameov"; gameOv.innerHTML = '<iframe title="Atrapa los archivos" allow="autoplay" referrerpolicy="no-referrer"></iframe>';
const gameFrame = gameOv.querySelector("iframe");
function openGame() { SFX.play("pick"); gameFrame.src = "juego.html?v=4"; gameOv.classList.add("on"); document.body.style.overflow = "hidden"; }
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
const IDLE_MS = 30 * 60 * 1000;
function touchIdle() {
  clearTimeout(idleT); if (!isAdmin) return;
  idleT = setTimeout(() => { token = ""; try { sessionStorage.removeItem("gh_token"); } catch {} setAdmin(false); toast("Sesión cerrada por inactividad"); }, IDLE_MS);
}
["pointerdown", "keydown"].forEach((ev) => addEventListener(ev, touchIdle, { passive: true }));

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
async function officePreview(ext, buf) {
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
  return box.childNodes.length ? box : vmsg("Este documento no tiene texto para mostrar.");
}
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
    } else if (["docx", "xlsx", "pptx"].includes(d.ext)) node = await officePreview(d.ext, buf);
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
    svg.append(sv("text", { x: 0, y: y + 13, class: "sv-t" }, `${r.l} · ${r.n} archivo${r.n === 1 ? "" : "s"}`));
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
  cap.append(barRows([{ l: "Archivos publicados", n: docs.length, size: total, cls: "bar-gb" }], 1073741824), el("p", "", "No incluye el historial de Git: los archivos que borras o reemplazas siguen ocupando espacio ahí."));
  body.append(cap);

  const vis = el("div", "schart"); vis.append(el("h3", "", "Visitas y dispositivos"));
  if (!STATS_ON) {
    vis.append(el("p", "", "Aún no está activado. Para saber cuántas personas entran, desde qué dispositivo y de dónde llegan:"));
    const ol = el("ol"); for (const t of ["Crea una cuenta gratis en goatcounter.com y elige un código (por ejemplo, minegocio).", "En app.js, dentro de CONFIG, escribe ese código en stats: \"minegocio\".", "Sube app.js de nuevo. Listo: empieza a contar."]) ol.append(el("li", "", t));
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
