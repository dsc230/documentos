/* Panel "Personalizar" (rueda de color, temas, armonía, rendimiento y sonido). Se descarga solo cuando lo abres. */
const THEME_PRESETS = [["Azul", 219, 1], ["Morado", 265, 0.85], ["Rosa", 330, 0.9], ["Rojo", 3, 0.95], ["Naranja", 24, 1], ["Dorado", 44, 1], ["Verde", 148, 0.85], ["Turquesa", 184, 0.9], ["Plata", 219, 0.08]];
const THEME_NAMES = [["Océano", 200, 0.95, "normal", "soft"], ["Atardecer", 335, 1, "normal", "soft"], ["Bosque", 140, 0.75, "deep", "soft"], ["Aurora", 165, 0.9, "normal", "contrast"],
  ["Neón", 300, 1, "deep", "contrast"], ["Sakura", 340, 0.55, "soft", "soft"], ["Lava", 8, 1, "deep", "mono"], ["Hielo", 195, 0.55, "soft", "mono"]];
const HARM = ["contrast", "soft", "mono"];
export function initThemeUI({ $, theme, setTheme, applyTheme, hslHex, THEME_DEF, autoPick, SFX, toast, burst, getEco, setEco }) {
const wheel = $("wheel"), WHEEL_R = 0.7;                      // a 70 % del radio el color ya es pleno
function paintWheel() {
  const ang = (theme.h * Math.PI) / 180, rr = Math.min(1, theme.s) * WHEEL_R;
  wheel.style.setProperty("--kx", (50 + 50 * rr * Math.sin(ang)).toFixed(2) + "%"); wheel.style.setProperty("--ky", (50 - 50 * rr * Math.cos(ang)).toFixed(2) + "%");
  wheel.setAttribute("aria-valuenow", Math.round(theme.h)); wheel.setAttribute("aria-valuetext", "Matiz " + Math.round(theme.h) + " grados, intensidad " + Math.round(theme.s * 100) + " %");
  $("themeHex").textContent = hslHex(theme.h, theme.s * 100, 68).toUpperCase();
  document.querySelectorAll("#depthSeg button").forEach((b) => b.classList.toggle("on", b.dataset.d === theme.d));
  document.querySelectorAll("#harmSeg button").forEach((b) => b.classList.toggle("on", b.dataset.m === theme.m));
  document.querySelectorAll("#named button").forEach((b) => b.classList.toggle("on", +b.dataset.h === theme.h && +b.dataset.s === theme.s && b.dataset.d === theme.d && b.dataset.m === theme.m));
  $("autoBtn").classList.toggle("on", theme.a); $("autoBtn").setAttribute("aria-pressed", theme.a); $("autoBtn").textContent = theme.a ? "Automático: sí" : "Automático";
  document.querySelectorAll("#presets button").forEach((b) => b.classList.toggle("on", Math.abs(+b.dataset.h - theme.h) < 1.5 && Math.abs(+b.dataset.s - theme.s) < 0.02));
}
function pickFromPointer(e) {
  const r = wheel.getBoundingClientRect(), dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2), rr = Math.hypot(dx, dy) / (r.width / 2);
  setTheme({ a: false, h: ((Math.atan2(dx, -dy) * 180) / Math.PI + 360) % 360, s: Math.min(1, rr / WHEEL_R) });
  applyTheme(false); paintWheel();
}
let dragging = false;
wheel.addEventListener("pointerdown", (e) => { dragging = true; document.documentElement.classList.add("dragging"); wheel.setPointerCapture(e.pointerId); pickFromPointer(e); e.preventDefault(); });
wheel.addEventListener("pointermove", (e) => { if (dragging) pickFromPointer(e); });
const endDrag = () => { if (!dragging) return; dragging = false; document.documentElement.classList.remove("dragging"); applyTheme(true); SFX.play("pick"); };
wheel.addEventListener("pointerup", endDrag); wheel.addEventListener("pointercancel", endDrag);
wheel.addEventListener("keydown", (e) => {                   // teclado: ← → cambian el color, ↑ ↓ la intensidad
  const k = e.key; if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(k)) return; e.preventDefault(); theme.a = false;
  if (k === "ArrowLeft") theme.h = (theme.h + 355) % 360; if (k === "ArrowRight") theme.h = (theme.h + 5) % 360;
  if (k === "ArrowUp") theme.s = Math.min(1, theme.s + 0.05); if (k === "ArrowDown") theme.s = Math.max(0, theme.s - 0.05);
  applyTheme(true); paintWheel();
});
THEME_PRESETS.forEach(([name, h, s]) => {
  const b = document.createElement("button"); b.type = "button"; b.title = name; b.setAttribute("aria-label", "Tema " + name); b.dataset.h = h; b.dataset.s = s;
  b.style.setProperty("--sw", hslHex(h, s * 100, 62)); $("presets").append(b);
  b.addEventListener("click", () => { setTheme({ a: false, h, s }); applyTheme(true); paintWheel(); SFX.play("pick"); });
});
$("themeReset").addEventListener("click", () => { setTheme({ ...THEME_DEF }); applyTheme(true); paintWheel(); toast("Tema original restaurado"); });
const openTheme = () => { paintWheel(); $("themeDlg").show(); SFX.play("pick"); };
const closeTheme = () => { const d = $("themeDlg"); if (d.open) d.close(); };
$("themeX").addEventListener("click", closeTheme); $("themeOk").addEventListener("click", () => { applyTheme(true); closeTheme(); toast("Tema guardado"); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && $("themeDlg").open) closeTheme(); });

document.querySelectorAll("#depthSeg button").forEach((b) => b.addEventListener("click", () => { setTheme({ a: false, d: b.dataset.d }); applyTheme(true); paintWheel(); SFX.play("pick"); }));

/* ----- v39: temas con nombre, armonía, sorpresa y cambio automático según la hora ----- */
THEME_NAMES.forEach(([name, h, s, d, m]) => {
  const b = document.createElement("button"); b.type = "button"; b.textContent = name; b.dataset.h = h; b.dataset.s = s; b.dataset.d = d; b.dataset.m = m;
  b.style.setProperty("--c1", hslHex(h, s * 100, 64)); b.style.setProperty("--c2", hslHex(h + (m === "contrast" ? 157 : m === "soft" ? 48 : 24), s * 100, 66)); $("named").append(b);
  b.addEventListener("click", () => { setTheme({ h, s, d, m, a: false }); applyTheme(true); paintWheel(); SFX.play("pick"); });
});
document.querySelectorAll("#harmSeg button").forEach((b) => b.addEventListener("click", () => { setTheme({ a: false, m: b.dataset.m }); applyTheme(true); paintWheel(); SFX.play("pick"); }));
$("surpriseBtn").addEventListener("click", () => {
  const ds = ["deep", "normal", "normal", "soft"], rd = (a, b) => a + Math.random() * (b - a);
  setTheme({ h: rd(0, 360), s: rd(0.6, 1), d: ds[(Math.random() * ds.length) | 0], m: HARM[(Math.random() * 3) | 0], a: false });
  applyTheme(true); paintWheel(); SFX.play("success"); burst(innerWidth / 2, innerHeight * 0.3, 40); toast("¡Sorpresa! Tu color: " + hslHex(theme.h, theme.s * 100, 68).toUpperCase());
});
$("autoBtn").addEventListener("click", () => {
  if (theme.a) { setTheme({ a: false }); applyTheme(true); paintWheel(); toast("Cambio automático apagado"); return; }
  setTheme({ ...autoPick(), a: true }); applyTheme(true); paintWheel(); SFX.play("pick"); toast("Cambiará solo: mañana, tarde, atardecer y noche");
});

document.querySelectorAll("#ecoSeg button").forEach((b) => b.addEventListener("click", () => { setEco(b.dataset.e); SFX.play("pick"); }));
/* sonido: apagado por defecto; aquí se enciende o apaga (también hay un botón pequeño en la tarjeta de descarga) */
const paintSfxSeg = () => document.querySelectorAll("#sfxSeg button").forEach((b) => b.classList.toggle("on", (b.dataset.s === "on") === SFX.on));
document.querySelectorAll("#sfxSeg button").forEach((b) => b.addEventListener("click", () => { if (SFX.on !== (b.dataset.s === "on")) SFX.toggle(); dispatchEvent(new Event("sfxchange")); paintSfxSeg(); }));
addEventListener("sfxchange", paintSfxSeg); addEventListener("themechange", () => { if ($("themeDlg").open && !dragging) paintWheel(); });
const baseOpen = openTheme; paintSfxSeg();
return { open: () => { paintSfxSeg(); baseOpen(); } };
}
