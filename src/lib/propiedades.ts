/**
 * Propiedades: tipos y reglas compartidas entre la pantalla, la API y la
 * búsqueda del cerebro. Sin React ni base de datos, para probarlas sueltas.
 */

export const OPERACIONES = ["arriendo", "venta"] as const;
export const TIPOS = ["Departamento", "Casa", "Oficina", "Terreno", "Otro"] as const;
export const MONEDAS = ["CLP", "UF"] as const;

export type Operacion = (typeof OPERACIONES)[number];
export type TipoPropiedad = (typeof TIPOS)[number];
export type Moneda = (typeof MONEDAS)[number];

export const TOPE_PROPIEDADES = 500;

export type PropiedadDto = {
  id: string;
  nombre: string;
  operacion: Operacion;
  tipo: TipoPropiedad;
  comuna: string;
  direccion: string | null;
  precio: number;
  moneda: Moneda;
  gastosComunes: number | null;
  dormitorios: number | null;
  banos: number | null;
  metros: number | null;
  descripcion: string | null;
  fotoPortada: string | null;
  fotoLiving: string | null;
  fotoDormitorio: string | null;
  fotoCocina: string | null;
  disponible: boolean;
};

/** Minúsculas y sin acentos: «Ñuñoa» y «nunoa» son la misma comuna. */
export function normalizarTexto(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();
}

/**
 * Costo mensual real de un arriendo en pesos: arriendo + gastos comunes.
 * Lo calcula el sistema para que el agente no sume de memoria. Null en
 * ventas, en arriendos en UF (sin valor de UF no hay cifra honesta) o cuando
 * no hay gastos comunes informados (se avisa aparte, no se asume cero).
 */
export function costoMensualTotalClp(p: {
  operacion: Operacion;
  precio: number;
  moneda: Moneda;
  gastosComunes: number | null;
}): number | null {
  if (p.operacion !== "arriendo" || p.moneda !== "CLP") return null;
  if (p.gastosComunes === null) return null;
  return p.precio + p.gastosComunes;
}
