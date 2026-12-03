/* Arranque seguro (archivo aparte porque la política CSP no permite scripts dentro del HTML) */
(function () {
  // 1) Anti-clickjacking: si OTRA web intenta meter esta página en un iframe, se oculta y se sale del marco
  try { if (window.top !== window.self) void window.top.location.href; }
  catch (e) { document.documentElement.style.display = "none"; try { window.top.location = window.self.location; } catch (_) {} }
  // 2) Plan B de la pantalla de carga: si app.js no llegara a cargar, se quita sola a los 8 s
  setTimeout(function () { var s = document.getElementById("splash"); if (s) s.classList.add("hide"); }, 8000);
})();
