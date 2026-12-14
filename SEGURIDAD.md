# Informe de seguridad — Biblioteca de documentos

Arquitectura: sitio **estático** en GitHub Pages. No hay servidor propio, base de datos ni cookies de sesión.
La única "puerta de escritura" es la API de GitHub, protegida por tu **token**.

## Riesgos revisados

| Riesgo | Estado | Qué se hizo |
|---|---|---|
| XSS (inyección de HTML/JS) | Corregido | Todo texto se escapa; cada documento leído del repo se **valida** (id, extensión, ruta, largos) y lo inválido se descarta. Sin `eval`. CSP estricta (`script-src 'self'`, sin scripts ni estilos en línea). Probado con un manifiesto malicioso: 0 inyecciones. |
| Robo del token (secreto) | Mitigado | Ya **no** se guarda de forma permanente: vive solo en la pestaña (`sessionStorage`), se borra al cerrar y caduca a los **30 min** sin actividad. Se envía solo a `api.github.com`. No hay llaves en el código (solo usuario y repo, que son públicos). |
| Panel de administrador "abierto" | Sin riesgo real | El panel es solo interfaz: sin token válido GitHub rechaza cualquier escritura. La protección real es el token (mínimo permiso, un solo repo, con vencimiento). |
| Subida insegura de archivos | Corregido | Lista blanca (Word, Excel, PowerPoint, .jpg .jpeg .png .mp3 .mp4), máx. 30 MB, y se comprueba la **firma real** del archivo (un .exe renombrado a .png o .docx se rechaza). Nombre saneado. Sin formatos con macros (.docm/.xlsm) y **sin SVG** (puede llevar scripts). |
| Rutas manipuladas / "inyección" | Corregido | Las rutas deben ser `files/nombre` sin `..`; así un manifiesto alterado no puede borrar ni leer otros archivos del repo. |
| CSRF | No aplica | No hay cookies; la autenticación va en una cabecera `Authorization`, que otro sitio no puede añadir. |
| SQL / NoSQL | No aplica | No existe base de datos ni consultas. |
| Clickjacking | Mitigado | `boot.js` oculta la página si otra web la mete en un iframe. El juego solo se muestra dentro de tu página. |
| Mensajes entre ventanas | Corregido | El cierre del juego valida origen y ventana emisora. |
| Cabeceras (CSP, etc.) | Parcial | GitHub Pages **no permite** cabeceras propias. Se aplicó CSP con `<meta>`. Para el resto, ver `_headers`. |
| Dependencias externas | Riesgo residual | Solo Google Fonts (limitado por la CSP). Para quitarlo, descarga las tipografías y súbelas a tu repo. |

## Qué configurar tú (lo más importante)

**En GitHub (cuenta):**
1. Activa la verificación en dos pasos (2FA) — Settings → Password and authentication. Es lo que más protege.
2. Token: fine-grained, **solo** el repo `documentos`, permiso **Contents: Read and write**, vencimiento corto (30–90 días). Si lo sospechas comprometido, revócalo ya.
3. Revisa Settings → Sessions y Security log de vez en cuando.

**En el repositorio `documentos`:**
1. Settings → Pages → marca **Enforce HTTPS**.
2. Settings → Code security: activa **Secret scanning** y **Push protection**.
3. Nunca subas el token al repo ni lo pegues en archivos. Si lo hicieras, revócalo.
4. Todo lo que subas es **público**: no publiques documentos con datos privados.

**Si usas dominio propio (opcional):** ponlo detrás de Cloudflare (plan gratis) y añade las cabeceras de `_headers` (Reglas → Transformar → Modificar cabecera de respuesta). Así obtienes CSP completa con `frame-ancestors`, HSTS, nosniff y Permissions-Policy.

## Límites honestos
- Una web estática no puede ocultar un panel de forma absoluta: la seguridad descansa en el token y en GitHub.
- Antes de publicar un archivo, escanéalo (por ejemplo en virustotal.com). El sitio verifica el formato, no si trae malware o macros.
- Esta revisión es del código; no sustituye una auditoría profesional si manejaras datos sensibles.

## Archivos con fecha de eliminación (programación)
- Cada archivo puede tener "visible desde" y "eliminar el". El público deja de ver lo vencido de inmediato; el robot `limpiar-vencidos.yml` (cada ~15 min) lo borra de verdad del repositorio.
- **Git guarda historial**: un archivo eliminado deja de estar en el sitio y en la rama, pero quien conozca el enlace de una versión anterior (commit) podría seguir descargándolo. No uses este sistema para información confidencial.
- **"Visible desde" no es secreto**: el archivo y la lista ya están en el repositorio público; solo se oculta en la página.
- El robot usa el permiso integrado de GitHub (`contents: write`), no tu token. Revisa en la pestaña Actions que siga activo: GitHub desactiva los robots programados de repositorios públicos tras 60 días sin actividad.

## Acceso con usuario y contraseña + descargas protegidas
- **Administrador:** entras con tu usuario de GitHub y tu token (el token es la contraseña). El token se guarda solo mientras la pestaña esté abierta y caduca a los 30 min sin actividad; solo se recuerda el nombre de usuario, nunca el token. El navegador puede ofrecerte guardarlo en su gestor de contraseñas.
- **Descarga protegida:** el archivo se **cifra en tu teléfono antes de subirse**; en GitHub solo hay datos cifrados. Quien descarga escribe usuario y contraseña y el archivo se descifra en su teléfono. Esto sí protege el contenido (no es solo un candado visual). Si se olvida la contraseña no hay forma de recuperar el archivo. Las contraseñas débiles se pueden adivinar probando muchas combinaciones: usa 12 caracteres o más.
- **Texto manipulado:** títulos y descripciones se limpian de caracteres invisibles, de cambio de dirección y de marcas apiladas ("texto zalgo"), y las tarjetas recortan cualquier desborde. Si no publicaste tú un documento con texto raro, revoca tu token en GitHub y crea otro.

## Lista sin límite, caché sin conexión y vista previa
- **Lista pública:** los visitantes leen `data/documents.json` desde `raw.githubusercontent.com` (no desde la API de GitHub, que limita a 60 consultas por hora por red). Los cambios pueden tardar hasta ~1 minuto en verse para el público; tú, como administrador, ves todo al instante.
- **Caché sin conexión (`sw.js`):** guarda la página, estilos, código e íconos para abrir rápido; la lista de archivos y los archivos nunca se guardan en esa caché (solo la última lista en el dispositivo, para mostrarla sin internet). Al cambiar la versión (`?v=NN` en `index.html`) cambia también `VER` en `sw.js`.
- **Vista previa:** se descarga y se descifra en el dispositivo; el texto de Word, Excel y PowerPoint se muestra como texto (nunca como HTML). Por eso la política CSP incluye `media-src blob:`.

## Registro de visitas (opcional, apagado por defecto)
- Se activa escribiendo tu código de **GoatCounter** en `CONFIG.stats` de `app.js`. Sin código no se envía nada a nadie.
- Se envía una imagen de 1 píxel con: página, tamaño de pantalla y de dónde llegó la persona (los enlaces compartidos desde la tarjeta llevan una etiqueta: WhatsApp, Correo o Enlace copiado). GoatCounter deduce tipo de dispositivo, navegador y país aproximado. **Sin cookies ni scripts de terceros**, y no se identifica a las personas.
- No se cuentan: tus visitas como administrador (el dispositivo queda marcado al iniciar sesión), ni a quien tenga activado "No rastrear".
- Aviso de privacidad: el pie de página cambia solo para informar del conteo cuando está activado.
- Límite: WhatsApp y otras apps no siempre indican de dónde viene un clic; por eso se etiquetan los enlaces compartidos.

## Revisión técnica (módulos, sesión, historial)
- **Cabeceras:** la política CSP ya va en `<meta>` en `index.html` y `juego.html`. Las demás cabeceras de `_headers` (X-Frame-Options, HSTS, nosniff…) NO se pueden poner con `<meta>`; solo funcionan si pasas a Cloudflare o Netlify.
- **Ventanas:** son elementos `<dialog>`, que el navegador oculta por sí solo hasta que se abren; probado con el CSS bloqueado: ninguna aparece.
- **Módulos:** `app.js` ya es módulo (`type="module"`). Se separaron `crypto.js` (cifrado) y `office.js` (vista previa de Office). Si subes archivos nuevos y falta alguno, la pantalla de carga avisa en vez de quedarse en blanco.
- **Subida con progreso:** el avance se mide con `XMLHttpRequest`. El cifrado no lleva barra porque tarda una fracción de segundo; la verificación de la contraseña (PBKDF2) es lo único lento y es a propósito.
- **Sesión de administrador:** se cierra tras **15 minutos** sin mover, tocar, escribir ni desplazar (se revisa también al volver de segundo plano).
- **Caché del Service Worker:** la lista (`data/`) y los archivos (`files/`) nunca se guardan en esa caché; solo código, estilos e íconos. La última lista se guarda aparte en el dispositivo y solo se usa sin internet.
- **Historial de Git:** un archivo borrado sigue en el historial. En Estadísticas ves el **tamaño real** del repositorio (con historial) y un aviso al pasar del 70% de 1 GB. `compactar-historial.yml` (solo manual, experimental) deja un único commit; borra TODO el historial anterior y no se puede deshacer. GitHub puede rechazar el envío por tocar archivos de `.github/workflows`; en ese caso no cambia nada.

## Mejoras de imagen profesional
- **config.js:** aquí van tu usuario, repositorio, código de GoatCounter y datos de contacto. Al actualizar `app.js` ya no pierdes esos datos.
- **Vista previa al compartir:** etiquetas `og:` y la imagen `og.jpg` (1200×630). Es la misma tarjeta para todo el sitio (una web estática no puede cambiarla por archivo). WhatsApp guarda mucho tiempo la vista previa vieja: si la cambias y no se actualiza, pega el enlace en developers.facebook.com/tools/debug y pulsa "Volver a extraer".
- **Contacto:** solo se muestra si llenas `about`, `whatsapp` o `email` en `config.js`; el número y el correo se validan antes de usarse en los enlaces.
- **Sonidos:** empiezan apagados; el visitante los activa con el botón de la esquina.

## Tema "Aurora"
- Fondo animado (`fx.js`): estrellas e íconos de archivo suaves; ~30 cuadros por segundo, se pausa con la pestaña oculta y se detiene con "reducir movimiento". Es solo decoración: no carga nada de internet.

## Ver y cambiar la contraseña de un archivo protegido
- La contraseña de un archivo protegido **no está dentro del archivo cifrado**, así que nadie (ni tú, ni GitHub, ni yo) puede recuperarla de ahí.
- Al protegerlo puedes marcar "Recordarla en este teléfono": usuario y contraseña se guardan **sin cifrar en el navegador de ese dispositivo** (nunca en GitHub) y solo se muestran en modo administrador. Úsalo solo en tu propio teléfono; "Borrar de este teléfono" las quita.
- **Cambiar** la contraseña: con la guardada (o escribiendo la actual) se descifra y se vuelve a cifrar con la nueva sin volver a subir el original. Si no la recuerdas y no está guardada: vuelve a elegir el archivo original y ponle una nueva; sin el original no hay forma de recuperarlo.
- Al proteger se pide repetir la contraseña (evita errores de dedo) y hay un ojito para verla mientras escribes.

## Archivos ZIP con sitio web (v32)
- Al elegir un `.zip` se **lee su índice en tu teléfono, sin descomprimirlo ni ejecutar nada**, y solo se acepta si contiene al menos un archivo HTML. Se cuentan también los CSS y JS y se muestran en la tarjeta.
- Se rechaza el ZIP si: tiene contraseña (no se puede verificar), trae rutas inseguras (`../`), contiene ejecutables (.exe, .bat, .msi, .dll, .jar, .apk, etc.), es ZIP64, tiene más de 3 000 archivos o pesa más de 300 MB descomprimido.
- Es una **comprobación de estructura, no un antivirus**: el contenido del JavaScript no se revisa. El sitio solo ofrece el ZIP para descargar; nunca lo abre ni lo ejecuta.
