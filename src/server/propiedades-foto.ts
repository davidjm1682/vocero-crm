import https from "node:https";
import { lookupPublico } from "@/server/inbox/descarga-remota";

/**
 * Baja la foto de una propiedad desde el enlace que cargó quien administra.
 * El enlace es dato de una persona, no del modelo, pero igual se trata como
 * ajeno: solo https, la IP se revisa AL CONECTAR (nada de red interna), con
 * tiempo y tamaño acotados y solo imágenes JPEG, PNG o WebP.
 */

const TOPE_BYTES = 5 * 1024 * 1024;
const TIEMPO_MS = 15_000;
const MAX_REDIRECCIONES = 3;
const TIPOS = ["image/jpeg", "image/png", "image/webp"];

export class FotoError extends Error {}

function pedir(url: URL, fin: number): Promise<{ status: number; location: string | null; tipo: string | null; body: Buffer | null }> {
  return new Promise((resolve, reject) => {
    const restante = fin - Date.now();
    if (restante <= 0) return reject(new FotoError("Se acabó el tiempo de descarga"));
    const req = https.get(
      url,
      { lookup: lookupPublico, headers: { accept: "image/*", "user-agent": "Vocero-CRM" } },
      (res) => {
        const status = res.statusCode ?? 0;
        if (status >= 300 && status < 400) {
          res.resume();
          return resolve({ status, location: res.headers.location ?? null, tipo: null, body: null });
        }
        if (status < 200 || status >= 300) {
          res.resume();
          return resolve({ status, location: null, tipo: null, body: null });
        }
        const trozos: Buffer[] = [];
        let total = 0;
        res.on("data", (c: Buffer) => {
          total += c.byteLength;
          if (total > TOPE_BYTES) {
            res.destroy();
            return reject(new FotoError("La foto pesa más de 5 MB"));
          }
          trozos.push(c);
        });
        res.on("end", () =>
          resolve({ status, location: null, tipo: (res.headers["content-type"] ?? "").split(";")[0]!.trim().toLowerCase(), body: Buffer.concat(trozos) })
        );
        res.on("error", () => reject(new FotoError("La descarga se cortó")));
      }
    );
    req.setTimeout(restante, () => req.destroy(new FotoError("Se acabó el tiempo de descarga")));
    req.on("error", (e) => reject(e instanceof FotoError ? e : new FotoError("No se pudo bajar la foto")));
  });
}

export async function descargarFoto(
  enlace: string
): Promise<{ data: Buffer; mimeType: string }> {
  const fin = Date.now() + TIEMPO_MS;
  let actual = enlace;
  for (let salto = 0; salto <= MAX_REDIRECCIONES; salto++) {
    let url: URL;
    try {
      url = new URL(actual);
    } catch {
      throw new FotoError("El enlace de la foto no es válido");
    }
    if (url.protocol !== "https:") throw new FotoError("La foto debe ser un enlace https");
    const r = await pedir(url, fin);
    if (r.status >= 300 && r.status < 400 && r.location) {
      actual = new URL(r.location, url).toString();
      continue;
    }
    if (!r.body) throw new FotoError(`La foto respondió ${r.status}`);
    if (!r.tipo || !TIPOS.includes(r.tipo)) throw new FotoError("El enlace no es una imagen JPEG, PNG o WebP");
    return { data: r.body, mimeType: r.tipo };
  }
  throw new FotoError("Demasiadas redirecciones");
}
