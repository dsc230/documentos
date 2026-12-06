/* CIFRADO de archivos protegidos (AES-256-GCM, clave derivada con PBKDF2 de 250 000 vueltas).
   Todo ocurre en el dispositivo: la contraseña nunca sale de ahí. Módulo independiente del resto del sitio. */
export const b64 = (u8) => btoa(String.fromCharCode(...u8));
export const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
export async function deriveKey(user, pass, salt, iter) {
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(user.trim().toLowerCase().normalize("NFC") + "\u0000" + pass), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", salt, iterations: iter, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
export async function encryptFile(file, user, pass) {
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12)), ci = crypto.getRandomValues(new Uint8Array(12)), n = 250000;
  const key = await deriveKey(user, pass, salt, n);
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, await file.arrayBuffer());
  const chk = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: ci }, key, new TextEncoder().encode("ok")));     // para verificar la contraseña sin bajar el archivo
  return { file: new File([ct], file.name + ".enc"), lock: { s: b64(salt), i: b64(iv), n, c: b64(chk), ci: b64(ci) } };
}
