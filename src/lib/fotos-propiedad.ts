/**
 * Una foto de propiedad es un enlace http(s) o un archivo subido, guardado como
 * `archivo:<nombre>`. Este módulo lo usan la pantalla y el servidor.
 */
export const PREFIJO_ARCHIVO = "archivo:";
export const NOMBRE_DE_FOTO = /^propfoto_[a-f0-9-]+\.(jpg|png)$/;

export function esFotoSubida(valor: string): boolean {
  return valor.startsWith(PREFIJO_ARCHIVO) && NOMBRE_DE_FOTO.test(valor.slice(PREFIJO_ARCHIVO.length));
}

/** De dónde carga la pantalla la miniatura. */
export function urlDeVista(valor: string): string {
  return esFotoSubida(valor) ? `/api/propiedades/foto/${valor.slice(PREFIJO_ARCHIVO.length)}` : valor;
}
