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
  branch: "main"
};
/* ╔══════════════════════════════════════════════════════════════════╗
   ║  👆👆👆                      FIN                      👆👆👆       ║
   ╚══════════════════════════════════════════════════════════════════╝ */

const MANIFEST = "data/documents.json";
const API = `https://api.github.com/repos/${CONFIG.owner}/${CONFIG.repo}/contents/`;
const RAW = `https://raw.githubusercontent.com/${CONFIG.owner}/${CONFIG.repo}/${CONFIG.branch}/`;

const TYPES = {
  docx: { key: "word",  label: "Word",       letter: "W" },
  xlsx: { key: "excel", label: "Excel",      letter: "X" },
  pptx: { key: "ppt",   label: "PowerPoint", letter: "P" },
  doc:  { key: "word",  label: "Word",       letter: "W" },   // formato antiguo
  xls:  { key: "excel", label: "Excel",      letter: "X" },   // formato antiguo
  ppt:  { key: "ppt",   label: "PowerPoint", letter: "P" }    // formato antiguo
};

/* ---------- Utilidades ---------- */
const $ = (id) => document.getElementById(id);
const ext = (n) => n.split(".").pop().toLowerCase();
const esc = (s = "") => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmtSize = (b) => b < 1048576 ? Math.max(1, Math.round(b / 1024)) + " KB" : (b / 1048576).toFixed(1) + " MB";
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

/* ---------- Estado ---------- */
let docs = [], filter = "all", term = "", editing = null, picked = null, enter = true, freshId = null;
let token = localStorage.getItem("gh_token") || "";   // tu "llave" de administrador
let isAdmin = false;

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
  return f ? { list: JSON.parse(fromB64(f.content)), sha: f.sha } : { list: [], sha: undefined };
}
// Aplica un cambio a la lista leyéndola fresca, para no pisar cambios previos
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
async function load() {
  if (!configured) return render();
  try { docs = (await readManifest()).list; enter = true; render(); }
  catch { toast("No se pudo cargar la lista. Revisa usuario/repositorio en app.js."); }
}
document.addEventListener("visibilitychange", () => { if (!document.hidden && !picked) load(); });

/* ---------- Dibujar tarjetas ---------- */
const sheetIcon = (l) => `<svg viewBox="0 0 64 78" fill="none" aria-hidden="true">
  <path d="M6 4h34l18 18v52H6z" fill="currentColor"/><path d="M40 4v18h18" fill="#fff" opacity=".35"/>
  <text x="32" y="60" text-anchor="middle" font-size="30" font-weight="800" fill="#fff" font-family="sans-serif">${l}</text></svg>`;

function render() {
  const list = docs.filter((d) => (filter === "all" || d.type === filter) &&
    `${d.title} ${d.description}`.toLowerCase().includes(term));
  $("count").textContent = list.length ? `${list.length} documento${list.length > 1 ? "s" : ""}` : "";
  $("empty").hidden = list.length > 0;
  $("empty").textContent = !configured ? "Falta poner tu usuario y repositorio en app.js."
    : docs.length ? "No hay resultados. Prueba con otra búsqueda o filtro." : "Aún no hay documentos publicados.";

  const anim = enter; enter = false;   // la animación de entrada solo corre al cargar o cambiar de filtro
  $("grid").innerHTML = list.map((d, i) => {
    const t = TYPES[d.ext] || TYPES.docx;
    return `<article class="card ${t.key}${anim ? " in" : ""}${d.id === freshId ? " fresh" : ""}" data-card="${d.id}" style="--i:${Math.min(i, 12)}">
      <div class="thumb">${sheetIcon(t.letter)}<span class="badge">${t.label} .${esc(d.ext)}</span></div>
      <div class="body">
        <h3>${esc(d.title)}</h3><p>${esc(d.description)}</p>
        <div class="meta">Actualizado ${fmtDate(new Date(d.updatedAt))} · ${fmtSize(d.size)}</div>
        <a class="dl" href="${RAW + encodeURI(d.path)}" download="${esc(d.fileName)}" target="_blank" rel="noopener">Descargar</a>
        ${isAdmin ? `<div class="adm">
          <button class="btn ghost" data-act="edit" data-id="${d.id}" type="button">Editar / reemplazar</button>
          <button class="btn ghost danger" data-act="del" data-id="${d.id}" type="button">Eliminar</button></div>` : ""}
      </div></article>`;
  }).join("");
}

/* ---------- Búsqueda y filtros ---------- */
$("search").addEventListener("input", (e) => { term = e.target.value.trim().toLowerCase(); render(); });
$("chips").addEventListener("click", (e) => {
  const b = e.target.closest(".chip"); if (!b) return;
  filter = b.dataset.f; enter = true;
  document.querySelectorAll(".chip").forEach((c) => c.classList.toggle("on", c === b));
  render();
});

/* ---------- Modo administrador (token de GitHub) ---------- */
function setAdmin(on) {
  isAdmin = on;
  $("adminPanel").hidden = !on;
  $("adminBtn").textContent = on ? "Salir del modo administrador" : "Modo administrador";
  if (!on) resetForm();
  render();
}
// Comprueba que el token realmente puede escribir en tu repositorio
async function verifyToken() {
  try {
    const r = await fetch(`https://api.github.com/repos/${CONFIG.owner}/${CONFIG.repo}`,
      { headers: { Authorization: `Bearer ${token}` } });
    return r.ok && (await r.json()).permissions?.push === true;
  } catch { return false; }
}
$("adminBtn").addEventListener("click", () => {
  if (!configured) return toast("Primero configura tu usuario y repositorio en app.js");
  if (isAdmin) { token = ""; localStorage.removeItem("gh_token"); return setAdmin(false); }
  $("loginErr").hidden = true; $("pass").value = ""; $("loginDlg").showModal();
});
$("loginCancel").addEventListener("click", () => $("loginDlg").close());
$("loginForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  token = $("pass").value.trim();
  if (await verifyToken()) { localStorage.setItem("gh_token", token); $("loginDlg").close(); setAdmin(true); }
  else { token = ""; $("loginErr").textContent = "Token no válido o sin permiso de escritura en este repositorio."; $("loginErr").hidden = false; }
});
if (token) verifyToken().then((ok) => ok ? setAdmin(true) : (token = "", localStorage.removeItem("gh_token")));

/* ---------- Formulario: elegir / arrastrar archivo ---------- */
function setFile(file) {
  if (!file) return;
  if (!TYPES[ext(file.name)]) return toast("Solo se aceptan .docx, .doc, .xlsx, .xls, .pptx o .ppt");
  if (file.size > 50 * 1048576) return toast("El archivo supera 50 MB");
  picked = file;
  $("drop").classList.remove("picked"); void $("drop").offsetWidth; $("drop").classList.add("picked");
  $("dropText").textContent = `${file.name} (${fmtSize(file.size)})`;
  if (!$("title").value) $("title").value = file.name.replace(/\.[^.]+$/, "");
}
$("file").addEventListener("change", (e) => setFile(e.target.files[0]));
["dragover", "dragenter"].forEach((ev) => $("drop").addEventListener(ev, (e) => { e.preventDefault(); $("drop").classList.add("over"); }));
["dragleave", "drop"].forEach((ev) => $("drop").addEventListener(ev, () => $("drop").classList.remove("over")));
$("drop").addEventListener("drop", (e) => { e.preventDefault(); setFile(e.dataTransfer.files[0]); });

function resetForm() {
  editing = null; picked = null; $("docForm").reset(); $("bar").hidden = true;
  $("dropText").textContent = "Arrastra aquí tu archivo o toca para elegirlo";
  $("formTitle").textContent = "Publicar un documento"; $("saveBtn").textContent = "Publicar";
  $("cancelBtn").hidden = true; $("saveBtn").disabled = false; $("drop").classList.remove("picked");
}
$("cancelBtn").addEventListener("click", resetForm);

/* ---------- Publicar o guardar cambios ---------- */
$("docForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const title = $("title").value.trim(), description = $("desc").value.trim();
  if (!editing && !picked) return toast("Elige un archivo para publicar");
  if (!title) return toast("Escribe un título");
  $("saveBtn").disabled = true; $("bar").removeAttribute("value"); $("bar").hidden = false; // barra indeterminada
  try {
    const patch = { title, description, updatedAt: new Date().toISOString() };
    if (picked) {                                   // archivo nuevo (publicar o reemplazar)
      const e2 = ext(picked.name);
      const path = `files/${Date.now()}_${picked.name.replace(/[^\w.\-]/g, "_")}`;
      await putFile(path, picked);
      Object.assign(patch, { path, fileName: picked.name, size: picked.size, ext: e2, type: TYPES[e2].key });
    }
    if (editing) {
      await mutate((l) => l.map((d) => d.id === editing.id ? { ...d, ...patch } : d), "Actualizar " + title);
      if (picked) await removeFile(editing.path);   // borra el archivo viejo
      toast("Cambios guardados");
    } else {
      const nd = { id: crypto.randomUUID(), ...patch };
      freshId = nd.id; setTimeout(() => (freshId = null), 2500);
      await mutate((l) => [nd, ...l], "Publicar " + title);
      toast("Publicado", { label: "Eliminar", fn: () => del(nd) });
    }
    resetForm();
  } catch (err) {
    console.error(err); toast("Error al guardar. Revisa que tu token tenga permiso Contents: Read and write.");
    $("saveBtn").disabled = false; $("bar").hidden = true;
  }
});

/* ---------- Editar / eliminar desde las tarjetas ---------- */
$("grid").addEventListener("click", async (e) => {
  const b = e.target.closest("[data-act]"); if (!b || !isAdmin) return;
  const d = docs.find((x) => x.id === b.dataset.id); if (!d) return;
  if (b.dataset.act === "edit") {
    resetForm(); editing = d;
    $("title").value = d.title; $("desc").value = d.description;
    $("dropText").textContent = "Toca para reemplazar el archivo (opcional)";
    $("formTitle").textContent = "Editar: " + d.title; $("saveBtn").textContent = "Guardar cambios";
    $("cancelBtn").hidden = false; $("adminPanel").scrollIntoView({ behavior: "smooth" });
  } else del(d);
});

async function del(d) {
  if (!confirm(`¿Eliminar "${d.title}"? Esta acción no se puede deshacer.`)) return;
  const card = document.querySelector(`[data-card="${d.id}"]`);
  if (card) { card.classList.add("out"); await new Promise((r) => setTimeout(r, 320)); }
  try {
    await mutate((l) => l.filter((x) => x.id !== d.id), "Eliminar " + d.title);
    await removeFile(d.path); toast("Eliminado");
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
