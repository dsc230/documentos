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
