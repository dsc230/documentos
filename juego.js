try { if (self !== top) void top.location.href; } catch (e) { document.documentElement.style.display = "none"; }   // solo se puede mostrar dentro de tu propia página

(() => {
"use strict";
try { const t = JSON.parse(localStorage.getItem("theme_v1") || "null"); if (t && isFinite(t.h) && isFinite(t.s)) { const r = document.documentElement; r.style.setProperty("--h", String(t.h)); r.style.setProperty("--s", String(t.s)); if (t.d === "deep" || t.d === "soft") r.dataset.depth = t.d; if (t.m === "soft" || t.m === "mono") r.dataset.harm = t.m; } } catch {}   // mismo tema de color que la web
const $ = (id) => document.getElementById(id), cv = $("cv"), ctx = cv.getContext("2d"), wrap = $("wrap");
const rnd = (a, b) => a + Math.random() * (b - a), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const calm = matchMedia("(prefers-reduced-motion:reduce)").matches;

/* ---------- Récord y sonido guardados en el dispositivo ---------- */
let record = 0, sndOn = true;
try { record = +localStorage.getItem("atrapa_record") || 0; sndOn = localStorage.getItem("atrapa_snd") !== "off"; } catch {}
const saveRecord = () => { try { localStorage.setItem("atrapa_record", record); } catch {} };

/* ---------- Sonidos sintetizados (Web Audio, sin archivos) ---------- */
let ac;
const AC = () => ac || (ac = new (window.AudioContext || window.webkitAudioContext)());
function tone(f, t0, d, type = "sine", v = .08, sl = 0) {
  const a = AC(), o = a.createOscillator(), g = a.createGain(), t = a.currentTime + t0;
  o.type = type; o.frequency.setValueAtTime(f, t); if (sl) o.frequency.exponentialRampToValueAtTime(f * sl, t + d);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .01); g.gain.exponentialRampToValueAtTime(.0001, t + d);
  o.connect(g).connect(a.destination); o.start(t); o.stop(t + d + .02);
}
const SND = {
  start: () => { tone(440, 0, .08, "triangle"); tone(880, .08, .12, "triangle"); },
  catch: () => { tone(660, 0, .09, "sine", .09); tone(990, .06, .12, "sine", .08); },
  bad: () => tone(160, 0, .32, "sawtooth", .07, .5),
  lvl: () => tone(500, 0, .25, "square", .035, 2),
  rec: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, i * .08, .3, "triangle", .1)),
  over: () => [392, 330, 262].forEach((f, i) => tone(f, i * .16, .3, "sine", .09))
};
const play = (n) => { if (!sndOn) return; try { if (AC().state === "suspended") AC().resume(); SND[n](); } catch {} };
const sndBtn = $("snd"), paintSnd = () => { sndBtn.dataset.on = sndOn; };
sndBtn.onclick = () => { sndOn = !sndOn; try { localStorage.setItem("atrapa_snd", sndOn ? "on" : "off"); } catch {} paintSnd(); play("catch"); };
paintSnd();
if (self !== top) { const ex = $("exit"); ex.style.display = "block"; ex.onclick = () => parent.postMessage("close-game", location.origin); }

/* ---------- Estado ---------- */
const TYPES = [{ k: "W", c: "#3D8BFF", n: "w" }, { k: "X", c: "#2FE07E", n: "x" }, { k: "P", c: "#FF8A4C", n: "p" }], VIRUS = { k: "!", c: "#FF3B4E", n: "v", virus: true };
const PCOL = { w: "#3D8BFF", x: "#2FE07E", p: "#FF8A4C", v: "#FF3B4E", c: "#35E0FF", g: "#FFD166" };
const FD = '"Unbounded","Arial Black",system-ui,sans-serif', PAD = 30;
let W = 0, H = 0, dpr = 1, cs = 60, t = 0, last = 0, running = false;
let score = 0, lives = 3, level = 0, spawnT = 0, prevRecord = 0, announced = false, shake = 0, flash = 0;
let items = [], parts = [], rings = [], texts = [], stars = [];
const pl = { x: 0, tx: 0, w: 110, y: 0, sq: 0 }, SP = {};

/* ---------- Sprites: cada brillo se dibuja UNA vez y luego solo se copia (así no hay lag) ---------- */
function mk(w, h, fn) { const c = document.createElement("canvas"); c.width = Math.ceil(w * dpr); c.height = Math.ceil(h * dpr); const x = c.getContext("2d"); x.scale(dpr, dpr); fn(x, w, h); return c; }
function rrp(x, a, b, w, h, r) { x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath(); }
function cardSprite(ty) {
  const s = cs, c = ty.c, cx = PAD + s / 2, cy = PAD + s / 2;
  return mk(s + PAD * 2, s + PAD * 2 + 22, (x) => {
    x.shadowColor = c; x.shadowBlur = 24; rrp(x, PAD, PAD, s, s, s * .24); x.fillStyle = c + "26"; x.fill(); x.lineWidth = 2.6; x.strokeStyle = c; x.stroke(); x.shadowBlur = 0;
    x.textAlign = "center"; x.textBaseline = "middle";
    if (ty.virus) {
      x.shadowColor = c; x.shadowBlur = 12; x.lineWidth = 3; x.lineJoin = "round";
      x.beginPath(); x.moveTo(cx, cy - s * .3); x.lineTo(cx + s * .31, cy + s * .22); x.lineTo(cx - s * .31, cy + s * .22); x.closePath(); x.stroke();
      x.fillStyle = "#fff"; x.font = `800 ${s * .3}px ${FD}`; x.fillText("!", cx, cy + s * .04); x.shadowBlur = 0;
      x.font = `800 ${Math.max(9, s * .15)}px ${FD}`; x.fillStyle = "#FF8590"; x.fillText("VIRUS", cx, PAD + s + 14);
    } else { x.shadowColor = c; x.shadowBlur = 16; x.fillStyle = "#fff"; x.font = `800 ${s * .44}px ${FD}`; x.fillText(ty.k, cx, cy + s * .03); }
  });
}
function cloudPath(x, cx, cy, w) {
  const h = w * .62; x.beginPath(); x.moveTo(cx - w * .38, cy + h * .38);
  x.bezierCurveTo(cx - w * .62, cy + h * .38, cx - w * .62, cy - h * .12, cx - w * .3, cy - h * .1);
  x.bezierCurveTo(cx - w * .3, cy - h * .55, cx + w * .12, cy - h * .62, cx + w * .2, cy - h * .2);
  x.bezierCurveTo(cx + w * .52, cy - h * .3, cx + w * .62, cy + h * .38, cx + w * .38, cy + h * .38); x.closePath();
}
function cloudSprite() {
  const w = pl.w, bw = w + 70, bh = w * .62 + 70;
  return mk(bw, bh, (x) => {
    const cx = bw / 2, cy = bh / 2; x.shadowColor = "#35E0FF"; x.shadowBlur = 26; cloudPath(x, cx, cy, w);
    const g = x.createLinearGradient(0, cy - w * .3, 0, cy + w * .25); g.addColorStop(0, "rgba(120,240,255,.4)"); g.addColorStop(1, "rgba(53,224,255,.1)");
    x.fillStyle = g; x.fill(); x.lineWidth = 3; x.strokeStyle = "#7FF2FF"; x.stroke(); x.shadowBlur = 0;
    x.lineCap = x.lineJoin = "round"; x.lineWidth = Math.max(3, w * .035); x.strokeStyle = "#B8FBFF"; const u = w * .1;
    x.beginPath(); x.moveTo(cx, cy - u * 1.6); x.lineTo(cx, cy + u * 1.1); x.moveTo(cx - u * 1.1, cy); x.lineTo(cx, cy + u * 1.2); x.lineTo(cx + u * 1.1, cy);
    x.moveTo(cx - u * 1.5, cy + u * 2); x.lineTo(cx + u * 1.5, cy + u * 2); x.stroke();
  });
}
function partSprite(shape, c) {                       // partículas con tema: chispas, hojitas de documento y bits 0/1
  return mk(30, 30, (x) => {
    x.translate(15, 15); x.shadowColor = c; x.shadowBlur = 8; x.fillStyle = x.strokeStyle = c; x.lineWidth = 1.6;
    if (shape === "dot") { x.beginPath(); x.arc(0, 0, 3.6, 0, 6.283); x.fill(); }
    else if (shape === "spark") { x.beginPath(); x.moveTo(0, -12); x.quadraticCurveTo(1.6, -1.6, 12, 0); x.quadraticCurveTo(1.6, 1.6, 0, 12); x.quadraticCurveTo(-1.6, 1.6, -12, 0); x.quadraticCurveTo(-1.6, -1.6, 0, -12); x.fill(); }
    else if (shape === "sheet") {
      x.fillStyle = c + "40"; rrp(x, -7, -9, 14, 18, 2.5); x.fill(); x.stroke();
      x.beginPath(); x.moveTo(-4, -3); x.lineTo(4, -3); x.moveTo(-4, 1); x.lineTo(4, 1); x.moveTo(-4, 5); x.lineTo(1, 5); x.stroke();
    } else { x.font = `800 16px ${FD}`; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(shape === "b0" ? "0" : "1", 0, 1); }
  });
}
function build() {
  SP.card = {}; SP.trail = {}; SP.p = {};
  for (const ty of [...TYPES, VIRUS]) {
    SP.card[ty.n] = cardSprite(ty);
    SP.trail[ty.n] = mk(cs * .72, cs * 2.4, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, ty.c + "00"); g.addColorStop(1, ty.c + "66"); x.fillStyle = g; x.fillRect(0, 0, w, h); });
  }
  for (const sh of ["dot", "spark", "sheet", "b0", "b1"]) for (const k in PCOL) SP.p[sh + k] = partSprite(sh, PCOL[k]);
  SP.star = mk(16, 16, (x) => { x.shadowColor = "#7FA8FF"; x.shadowBlur = 6; x.fillStyle = "#CFE0FF"; x.beginPath(); x.arc(8, 8, 2.2, 0, 6.283); x.fill(); });
  SP.cloud = cloudSprite();
  SP.bg = mk(W, H, (x) => {                           // fondo con nebulosas suaves
    x.fillStyle = "#0b0f19"; x.fillRect(0, 0, W, H);
    for (const [px, py, r, c] of [[.12, .08, .95, "70,120,255,.24"], [.92, .2, .8, "150,90,255,.2"], [.85, .95, .9, "255,120,70,.2"], [.3, 1, .7, "40,210,140,.12"]]) {
      const g = x.createRadialGradient(W * px, H * py, 0, W * px, H * py, W * r); g.addColorStop(0, `rgba(${c})`); g.addColorStop(1, "rgba(0,0,0,0)"); x.fillStyle = g; x.fillRect(0, 0, W, H);
    }
  });
  SP.grid = mk(W, H + 40, (x) => { x.strokeStyle = "rgba(110,160,255,.07)"; x.lineWidth = 1; x.beginPath(); for (let i = 0; i <= W; i += 40) { x.moveTo(i + .5, 0); x.lineTo(i + .5, H + 40); } for (let j = 0; j <= H + 40; j += 40) { x.moveTo(0, j + .5); x.lineTo(W, j + .5); } x.stroke(); });
}
function fit() {
  dpr = Math.min(1.75, devicePixelRatio || 1); W = wrap.clientWidth; H = wrap.clientHeight; cv.width = W * dpr; cv.height = H * dpr;
  cs = clamp(W * .15, 54, 78); pl.w = clamp(W * .3, 92, 132); pl.y = H - Math.max(72, H * .1);
  pl.tx = clamp(pl.tx || W / 2, pl.w / 2, W - pl.w / 2); pl.x = pl.x || pl.tx;
  stars = Array.from({ length: 40 }, () => ({ x: rnd(0, W), y: rnd(0, H), s: rnd(4, 9), v: rnd(4, 18), p: rnd(0, 6) }));
  build();
}
addEventListener("resize", fit);

/* ---------- Marcador ---------- */
const HEART = '<svg class="hp" viewBox="0 0 24 22"><path d="M12 20.5S2 14 2 7.8C2 4.6 4.5 2.5 7.2 2.5c1.9 0 3.7 1 4.8 2.7 1.1-1.7 2.9-2.7 4.8-2.7 2.7 0 5.2 2.1 5.2 5.3C22 14 12 20.5 12 20.5z"/></svg>';
const livesEl = $("lives"); livesEl.innerHTML = HEART.repeat(3);
function hud() {
  $("sc").textContent = score; $("rc").textContent = record;
  $("rc").classList.toggle("gold", prevRecord > 0 && score > prevRecord);
  [...livesEl.children].forEach((h, i) => h.classList.toggle("off", i >= lives));
}

/* ---------- Partida ---------- */
function reset() {
  score = 0; lives = 3; level = 0; items = []; parts = []; rings = []; texts = []; spawnT = .5; shake = flash = 0;
  prevRecord = record; announced = false; pl.tx = pl.x = W / 2; hud();
}
function startGame() { reset(); running = true; $("start").classList.remove("on"); $("over").classList.remove("on"); play("start"); }
function gameOver() {
  running = false; saveRecord(); play(score > prevRecord && score > 0 ? "rec" : "over");
  $("fs").textContent = score; $("fr").textContent = record; $("newrec").hidden = !(score > prevRecord && score > 0);
  setTimeout(() => $("over").classList.add("on"), 500);
}
$("play").onclick = startGame; $("again").onclick = startGame;

function spawn() {
  const virus = Math.random() < .2 + Math.min(.12, level * .012);
  items.push({ x: rnd(cs / 2 + 8, W - cs / 2 - 8), y: -cs, vy: H * .24 * (1 + level * .1) * rnd(.9, 1.15), ty: virus ? VIRUS : TYPES[Math.random() * 3 | 0], ph: rnd(0, 6) });
}
function addParts(x, y, shape, key, n, vmin, vmax, sc) {
  for (let i = 0; i < n; i++) { const a = rnd(0, 6.283), v = rnd(vmin, vmax); parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 50, sp: SP.p[shape + key], l: 1, d: rnd(1.1, 1.9), sc: rnd(sc * .7, sc * 1.15), r: rnd(0, 6), vr: rnd(-7, 7) }); }
  if (parts.length > 150) parts.splice(0, parts.length - 150);
}
function burstCatch(x, y, ty) {                       // chispas + hojitas de documento + destellos dorados + onda de choque
  const k = ty.n; addParts(x, y, "spark", k, 7, 90, 260, 1); addParts(x, y, "sheet", k, 5, 70, 200, 1); addParts(x, y, "dot", k, 6, 40, 220, .9); addParts(x, y, "spark", "g", 3, 60, 160, .7);
  rings.push({ x, y, r: 12, l: 1, c: ty.c });
}
function burstVirus(x, y) {                           // bits 0 y 1 rotos, como un "bug"
  addParts(x, y, "b0", "v", 8, 80, 260, 1); addParts(x, y, "b1", "v", 8, 80, 260, 1); addParts(x, y, "dot", "v", 6, 40, 200, .9);
  rings.push({ x, y, r: 12, l: 1, c: "#FF3B4E" });
}
const say = (x, y, txt, c) => texts.push({ x, y, txt, c, l: 1 });

function update(dt) {
  pl.x += (pl.tx - pl.x) * Math.min(1, dt * 16); pl.sq = Math.max(0, pl.sq - dt * 5);
  if (!running) return;
  spawnT -= dt; if (spawnT <= 0) { spawn(); spawnT = Math.max(.32, 1 - level * .07) * rnd(.8, 1.2); }
  for (const it of items) {
    it.y += it.vy * dt;
    if (!(Math.abs(it.x - pl.x) < pl.w * .42 + cs * .35 && Math.abs(it.y - pl.y) < cs * .5 + pl.w * .22)) continue;
    it.dead = true;
    if (it.ty.virus) {
      lives--; shake = calm ? 0 : .4; flash = .35; play("bad"); burstVirus(it.x, it.y);
      const h = livesEl.children[lives]; if (h) { h.classList.add("hit"); setTimeout(() => h.classList.remove("hit"), 520); }
      if (lives <= 0) { hud(); gameOver(); return; }
    } else {
      score += 10; pl.sq = 1; play("catch"); burstCatch(it.x, it.y, it.ty); say(it.x, it.y - 24, "+10", it.ty.c);
      if (Math.floor(score / 50) > level) { level++; say(W / 2, H * .35, "¡MÁS RÁPIDO!", "#FFD166"); play("lvl"); addParts(W / 2, H * .35, "spark", "g", 10, 120, 300, 1); }
      if (score > record) {
        record = score;
        if (prevRecord > 0 && !announced) { announced = true; play("rec"); const n = $("nr"); n.classList.remove("show"); void n.offsetWidth; n.classList.add("show"); addParts(W / 2, 130, "spark", "g", 14, 100, 320, 1.1); }
      }
    }
    hud();
  }
  items = items.filter((i) => !i.dead && i.y < H + cs);
}

/* ---------- Dibujo (solo copias de sprites: rápido incluso con muchas partículas) ---------- */
function draw() {
  const sx = shake > 0 ? rnd(-1, 1) * shake * 22 : 0, sy = shake > 0 ? rnd(-1, 1) * shake * 22 : 0;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.globalAlpha = 1; ctx.drawImage(SP.bg, 0, 0, W, H);
  ctx.setTransform(dpr, 0, 0, dpr, sx * dpr, sy * dpr);
  ctx.drawImage(SP.grid, 0, (t * 18) % 40 - 40, W, H + 40);
  for (const s of stars) { ctx.globalAlpha = .35 + .65 * Math.abs(Math.sin(t * 1.4 + s.p)); ctx.drawImage(SP.star, s.x - s.s / 2, s.y - s.s / 2, s.s, s.s); }
  ctx.globalAlpha = 1;
  const tw = cs * .72, th = cs * 2.4, cw = cs + PAD * 2, ch = cs + PAD * 2 + 22;
  for (const it of items) {
    ctx.drawImage(SP.trail[it.ty.n], it.x - tw / 2, it.y - th, tw, th);
    const r = Math.sin(t * 2.2 + it.ph) * .07, c = Math.cos(r) * dpr, s = Math.sin(r) * dpr;
    ctx.setTransform(c, s, -s, c, (it.x + sx) * dpr, (it.y + sy) * dpr); ctx.drawImage(SP.card[it.ty.n], -cw / 2, -(PAD + cs / 2), cw, ch);
    ctx.setTransform(dpr, 0, 0, dpr, sx * dpr, sy * dpr);
  }
  const pw = SP.cloud.width / dpr, ph = SP.cloud.height / dpr;
  ctx.globalAlpha = .18; ctx.drawImage(SP.cloud, pl.x - (pl.tx - pl.x) * .9 - pw / 2, pl.y - ph / 2, pw, ph); ctx.globalAlpha = 1;
  ctx.setTransform(dpr * (1 + .12 * pl.sq), 0, 0, dpr * (1 - .16 * pl.sq), (pl.x + sx) * dpr, (pl.y + sy) * dpr); ctx.drawImage(SP.cloud, -pw / 2, -ph / 2, pw, ph);
  ctx.setTransform(dpr, 0, 0, dpr, sx * dpr, sy * dpr);
  for (const g of rings) { ctx.globalAlpha = Math.max(0, g.l) * .8; ctx.strokeStyle = g.c; ctx.lineWidth = 1 + 3 * g.l; ctx.beginPath(); ctx.arc(g.x, g.y, g.r, 0, 6.283); ctx.stroke(); }
  for (const p of parts) {
    const c = Math.cos(p.r) * p.sc, s = Math.sin(p.r) * p.sc; ctx.globalAlpha = Math.min(1, p.l);
    ctx.setTransform(c * dpr, s * dpr, -s * dpr, c * dpr, (p.x + sx) * dpr, (p.y + sy) * dpr); ctx.drawImage(p.sp, -15, -15, 30, 30);
  }
  ctx.setTransform(dpr, 0, 0, dpr, sx * dpr, sy * dpr); ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.lineJoin = "round";
  for (const f of texts) {
    ctx.globalAlpha = Math.max(0, f.l); ctx.font = `800 ${f.txt.length > 3 ? 18 : 26}px ${FD}`; ctx.lineWidth = 6; ctx.strokeStyle = f.c + "88"; ctx.strokeText(f.txt, f.x, f.y); ctx.fillStyle = "#fff"; ctx.fillText(f.txt, f.x, f.y);
  }
  ctx.globalAlpha = 1; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (flash > 0) {                                    // destello rojo + barras de "glitch"
    ctx.fillStyle = `rgba(255,40,60,${Math.min(.4, flash * 1.2)})`; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "rgba(255,90,110,.35)"; for (let i = 0; i < 3; i++) ctx.fillRect(0, rnd(0, H), W, rnd(2, 9));
  }
}

/* ---------- Bucle principal ---------- */
function frame(now) {
  const dt = Math.min(.05, (now - last) / 1000 || 0); last = now; t += dt;
  for (const s of stars) { s.y += s.v * dt; if (s.y > H) { s.y = -4; s.x = rnd(0, W); } }
  for (const p of parts) { p.vy += 420 * dt; p.vx *= .992; p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.vr * dt; p.l -= dt * p.d * .8; }
  for (const g of rings) { g.r += 340 * dt; g.l -= dt * 2.4; }
  for (const f of texts) { f.y -= 55 * dt; f.l -= dt * .9; }
  parts = parts.filter((p) => p.l > 0); rings = rings.filter((g) => g.l > 0); texts = texts.filter((f) => f.l > 0);
  shake = Math.max(0, shake - dt); flash = Math.max(0, flash - dt);
  update(dt); draw(); requestAnimationFrame(frame);
}

/* ---------- Controles: mouse, dedo y flechas ---------- */
const move = (cx) => { pl.tx = clamp(cx - wrap.getBoundingClientRect().left, pl.w / 2, W - pl.w / 2); };
wrap.addEventListener("pointermove", (e) => move(e.clientX));
wrap.addEventListener("pointerdown", (e) => move(e.clientX));
addEventListener("keydown", (e) => {
  if (e.key === "ArrowLeft") pl.tx = clamp(pl.tx - 50, pl.w / 2, W - pl.w / 2);
  if (e.key === "ArrowRight") pl.tx = clamp(pl.tx + 50, pl.w / 2, W - pl.w / 2);
});

fit(); hud(); requestAnimationFrame(frame);
if (document.fonts) Promise.race([document.fonts.load('800 20px Unbounded'), new Promise((r) => setTimeout(r, 2500))]).then(build).catch(() => {});   // redibuja con la tipografía ya cargada
})();
