/* Arranque seguro (archivo aparte porque la política CSP no permite scripts dentro del HTML) */
(function () {
  // 1) Anti-clickjacking: si OTRA web intenta meter esta página en un iframe, se oculta y se sale del marco
  try { if (window.top !== window.self) void window.top.location.href; }
  catch (e) { document.documentElement.style.display = "none"; try { window.top.location = window.self.location; } catch (_) {} }
  // 2) Plan B de la pantalla de carga: si app.js no llegara a cargar, se quita sola a los 8 s
  setTimeout(function () { var s = document.getElementById("splash"); if (s && !s.classList.contains("fail")) s.classList.add("hide"); }, 8000);
  // 3) Si falta algún archivo del sitio (por ejemplo, subiste uno nuevo y olvidaste otro), avisa en vez de dejar la pantalla en blanco
  window.addEventListener("error", function (ev) {
    var t = ev.target; if (!t || t.tagName !== "SCRIPT") return;
    var s = document.getElementById("splash"); if (!s) return;
    s.classList.add("fail"); var p = s.querySelector("p");
    if (p) p.textContent = "No se pudo cargar la página. Revisa tu internet y recarga; si sigue igual, falta actualizar algún archivo.";
  }, true);
})();
