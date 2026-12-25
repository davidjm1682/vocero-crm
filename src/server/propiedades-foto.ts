import { randomUUID } from "node:crypto";
import https from "node:https";
import { esFotoSubida, PREFIJO_ARCHIVO } from "@/lib/fotos-propiedad";
import { guardarMedia, leerMedia } from "@/lib/storage/medios";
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

/** El tipo real según los primeros bytes: no se cree el que declara el navegador. */
function tipoDeImagen(data: Buffer): { mimeType: string; ext: "jpg" | "png" } | null {
  if (data.length > 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) {
    return { mimeType: "image/jpeg", ext: "jpg" };
  }
  if (data.length > 8 && data.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))) {
    return { mimeType: "image/png", ext: "png" };
  }
  return null;
}

/** Guarda una foto subida y devuelve la referencia `archivo:…` para la ficha. */
export async function guardarFotoSubida(organizationId: string, data: Buffer): Promise<string> {
  if (data.byteLength > TOPE_BYTES) throw new FotoError("La foto pesa más de 5 MB");
  const tipo = tipoDeImagen(data);
  if (!tipo) throw new FotoError("El archivo no es una foto JPEG o PNG");
  const nombre = `propfoto_${randomUUID()}.${tipo.ext}`;
  await guardarMedia(organizationId, nombre, data, tipo.mimeType);
  return `${PREFIJO_ARCHIVO}${nombre}`;
}

/** La foto de una ficha, venga de un archivo subido o de un enlace. */
export async function obtenerFoto(
  organizationId: string,
  valor: string
): Promise<{ data: Buffer; mimeType: string }> {
  if (!valor.startsWith(PREFIJO_ARCHIVO)) return descargarFoto(valor);
  if (!esFotoSubida(valor)) throw new FotoError("La referencia de la foto no es válida");
  const data = await leerMedia(organizationId, valor.slice(PREFIJO_ARCHIVO.length)).catch(() => null);
  const tipo = data ? tipoDeImagen(data) : null;
  if (!data || !tipo) throw new FotoError("No se encontró el archivo de la foto");
  return { data, mimeType: tipo.mimeType };
}
