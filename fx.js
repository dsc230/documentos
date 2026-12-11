/* FONDO ANIMADO: estrellas y pequeños íconos de archivo (W, X, P, MP3, IMG, MP4) que suben despacio.
   Ligero a propósito: los brillos se dibujan UNA vez, ~30 cuadros por segundo, se pausa con la pestaña oculta
   y se queda quieto si el teléfono tiene activado "reducir movimiento". */
export function startBg() {
  const cv = document.getElementById("bg"); if (!cv) return; const ctx = cv.getContext("2d"); if (!ctx) return;
  const calm = matchMedia("(prefers-reduced-motion:reduce)").matches, rnd = (a, b) => a + Math.random() * (b - a);
  const KINDS = [["W", "#5B93FF"], ["X", "#3DDC84"], ["P", "#FF8A5C"], ["MP3", "#A78BFA"], ["IMG", "#FF6FB5"], ["MP4", "#FFC24B"]];
  let W = 0, H = 0, dpr = 1, last = 0, stars = [], glyphs = [], spr = [];
  function sprite(label, c) {
    const s = 60, k = document.createElement("canvas"); k.width = k.height = Math.ceil(s * dpr); const x = k.getContext("2d"); x.scale(dpr, dpr);
    x.shadowColor = c; x.shadowBlur = 14; x.strokeStyle = c; x.lineWidth = 2; x.fillStyle = c + "26";
    x.beginPath(); x.roundRect ? x.roundRect(10, 10, 40, 40, 11) : x.rect(10, 10, 40, 40); x.fill(); x.stroke(); x.shadowBlur = 0;
    x.fillStyle = "#fff"; x.textAlign = "center"; x.textBaseline = "middle"; x.font = `800 ${label.length > 1 ? 12 : 19}px system-ui,sans-serif`; x.fillText(label, 30, 31); return k;
  }
  function fit() {
    dpr = Math.min(1.5, devicePixelRatio || 1); W = innerWidth; H = innerHeight; cv.width = Math.ceil(W * dpr); cv.height = Math.ceil(H * dpr);
    spr = KINDS.map(([l, c]) => sprite(l, c));
    stars = Array.from({ length: Math.min(70, Math.round(W * H / 15000)) }, () => ({ x: rnd(0, W), y: rnd(0, H), r: rnd(.5, 1.5), p: rnd(0, 6), v: rnd(2, 9) }));
    glyphs = Array.from({ length: W < 700 ? 6 : 10 }, () => ({ x: rnd(0, W), y: rnd(0, H), k: Math.random() * 6 | 0, s: rnd(.55, 1), a: rnd(.16, .34), r: rnd(0, 6), vr: rnd(-.25, .25), vy: rnd(8, 20), vx: rnd(-5, 5) }));
    draw(0);
  }
  function draw(dt) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H); const t = performance.now() / 1000;
    ctx.fillStyle = "#CFE0FF";
    for (const s of stars) { s.y -= s.v * dt; if (s.y < -2) { s.y = H + 2; s.x = rnd(0, W); } ctx.globalAlpha = .25 + .6 * Math.abs(Math.sin(t * .9 + s.p)); ctx.fillRect(s.x, s.y, s.r * 1.6, s.r * 1.6); }
    for (const g of glyphs) {
      g.y -= g.vy * dt; g.x += g.vx * dt; g.r += g.vr * dt; if (g.y < -50) { g.y = H + 50; g.x = rnd(0, W); }
      const c = Math.cos(g.r) * g.s, sn = Math.sin(g.r) * g.s; ctx.globalAlpha = g.a;
      ctx.setTransform(c * dpr, sn * dpr, -sn * dpr, c * dpr, g.x * dpr, g.y * dpr); ctx.drawImage(spr[g.k], -30, -30, 60, 60);
    }
    ctx.globalAlpha = 1; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  function frame(now) { requestAnimationFrame(frame); if (now - last < 33) return; const dt = Math.min(.1, (now - last) / 1000); last = now; draw(dt); }
  let tm; addEventListener("resize", () => { clearTimeout(tm); tm = setTimeout(fit, 250); });
  fit(); if (!calm) requestAnimationFrame(frame);
}
