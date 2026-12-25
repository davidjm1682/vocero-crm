import { esFotoSubida } from "@/lib/fotos-propiedad";
import { and, asc, count, desc, eq, gte, lte, type SQL } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/lib/db";
import { newId } from "@/lib/db/ids";
import { scoped } from "@/lib/db/tenant";
import {
  costoMensualTotalClp,
  MONEDAS,
  normalizarTexto,
  OPERACIONES,
  TIPOS,
  TOPE_PROPIEDADES,
  type Moneda,
  type Operacion,
  type PropiedadDto,
  type TipoPropiedad,
} from "@/lib/propiedades";

/**
 * Catálogo de propiedades de la organización. Las rutas solo validan sesión y
 * permiso; aquí vive lo demás, para probarlo.
 */

export class PropiedadError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string
  ) {
    super(message);
  }
}

const textoOpcional = z
  .string()
  .trim()
  .max(2000)
  .optional()
  .nullable()
  .transform((v) => (v ? v : null));

const urlOpcional = z
  .string()
  .trim()
  .max(1000)
  .optional()
  .nullable()
  .transform((v) => (v ? v : null))
  .refine((v) => v === null || /^https?:\/\//i.test(v) || esFotoSubida(v), {
    message: "la foto debe ser un archivo subido o un enlace http(s)",
  });

const enteroOpcional = z
  .number()
  .int()
  .min(0)
  .max(2_000_000_000)
  .optional()
  .nullable()
  .transform((v) => v ?? null);

export const propiedadSchema = z.object({
  nombre: z.string().trim().min(1, "ponle un nombre").max(160),
  operacion: z.enum(OPERACIONES),
  tipo: z.enum(TIPOS),
  comuna: z.string().trim().min(1, "falta la comuna").max(80),
  direccion: textoOpcional,
  precio: z.number().int().min(0).max(2_000_000_000),
  moneda: z.enum(MONEDAS).default("CLP"),
  gastosComunes: enteroOpcional,
  dormitorios: enteroOpcional,
  banos: enteroOpcional,
  metros: enteroOpcional,
  descripcion: textoOpcional,
  fotoPortada: urlOpcional,
  fotoLiving: urlOpcional,
  fotoDormitorio: urlOpcional,
  fotoCocina: urlOpcional,
  disponible: z.boolean().default(true),
});

export type PropiedadInput = z.infer<typeof propiedadSchema>;

function aDto(f: typeof schema.propiedad.$inferSelect): PropiedadDto {
  return {
    id: f.id,
    nombre: f.nombre,
    operacion: f.operacion,
    tipo: f.tipo,
    comuna: f.comuna,
    direccion: f.direccion,
    precio: f.precio,
    moneda: f.moneda,
    gastosComunes: f.gastosComunes,
    dormitorios: f.dormitorios,
    banos: f.banos,
    metros: f.metros,
    descripcion: f.descripcion,
    fotoPortada: f.fotoPortada,
    fotoLiving: f.fotoLiving,
    fotoDormitorio: f.fotoDormitorio,
    fotoCocina: f.fotoCocina,
    disponible: f.disponible,
  };
}

export async function listarPropiedades(organizationId: string): Promise<PropiedadDto[]> {
  const filas = await getDb()
    .select()
    .from(schema.propiedad)
    .where(scoped(schema.propiedad.organizationId, organizationId))
    .orderBy(desc(schema.propiedad.updatedAt));
  return filas.map(aDto);
}

export async function crearPropiedad(
  organizationId: string,
  datos: PropiedadInput
): Promise<PropiedadDto> {
  const db = getDb();
  const [{ n } = { n: 0 }] = await db
    .select({ n: count() })
    .from(schema.propiedad)
    .where(scoped(schema.propiedad.organizationId, organizationId));
  if (n >= TOPE_PROPIEDADES) {
    throw new PropiedadError(409, "tope", `Se llegó al tope de ${TOPE_PROPIEDADES} propiedades`);
  }
  const [fila] = await db
    .insert(schema.propiedad)
    .values({ id: newId("propiedad"), organizationId, ...datos })
    .returning();
  return aDto(fila!);
}

export async function editarPropiedad(
  organizationId: string,
  id: string,
  datos: PropiedadInput
): Promise<PropiedadDto> {
  const [fila] = await getDb()
    .update(schema.propiedad)
    .set({ ...datos, updatedAt: new Date() })
    .where(scoped(schema.propiedad.organizationId, organizationId, eq(schema.propiedad.id, id)))
    .returning();
  if (!fila) throw new PropiedadError(404, "no_existe", "La propiedad no existe");
  return aDto(fila);
}

export async function borrarPropiedad(organizationId: string, id: string): Promise<void> {
  const borradas = await getDb()
    .delete(schema.propiedad)
    .where(scoped(schema.propiedad.organizationId, organizationId, eq(schema.propiedad.id, id)))
    .returning({ id: schema.propiedad.id });
  if (borradas.length === 0) throw new PropiedadError(404, "no_existe", "La propiedad no existe");
}

export type FiltroBusqueda = {
  id?: string;
  operacion?: Operacion;
  comuna?: string;
  tipo?: TipoPropiedad;
  precioMax?: number;
  moneda?: Moneda;
  dormitoriosMin?: number;
  limite?: number;
};

export type ResultadoBusqueda = PropiedadDto & {
  /** Arriendo + gastos comunes en pesos, calculado aquí (null si no se puede). */
  costoMensualTotalClp: number | null;
  /** Avisos que el agente debe respetar (p. ej. gastos comunes sin informar). */
  avisos: string[];
};

/**
 * Búsqueda para el cerebro. Solo propiedades disponibles. La comuna se
 * compara sin acentos ni mayúsculas. El tope de precio solo compara con
 * propiedades de la misma moneda: sin el valor de la UF no se convierte.
 */
export async function buscarPropiedades(
  organizationId: string,
  f: FiltroBusqueda
): Promise<ResultadoBusqueda[]> {
  const t = schema.propiedad;
  const condiciones: (SQL | undefined)[] = [eq(t.disponible, true)];
  if (f.id) condiciones.push(eq(t.id, f.id));
  if (f.operacion) condiciones.push(eq(t.operacion, f.operacion));
  if (f.tipo) condiciones.push(eq(t.tipo, f.tipo));
  if (f.dormitoriosMin) condiciones.push(gte(t.dormitorios, f.dormitoriosMin));
  if (f.precioMax && f.moneda) {
    condiciones.push(eq(t.moneda, f.moneda), lte(t.precio, f.precioMax));
  }
  const filas = await getDb()
    .select()
    .from(t)
    .where(scoped(t.organizationId, organizationId, and(...condiciones)))
    .orderBy(asc(t.precio))
    .limit(200);

  const comuna = f.comuna ? normalizarTexto(f.comuna) : null;
  return filas
    .filter((p) => (comuna ? normalizarTexto(p.comuna) === comuna : true))
    .slice(0, Math.min(Math.max(f.limite ?? 5, 1), 10))
    .map((p) => {
      const dto = aDto(p);
      const avisos: string[] = [];
      if (dto.operacion === "arriendo" && dto.gastosComunes === null) {
        avisos.push("Gastos comunes no informados: no los menciones ni los asumas en cero.");
      }
      if (dto.operacion === "arriendo" && dto.moneda === "UF") {
        avisos.push("Arriendo en UF: no conviertas a pesos, no hay valor de UF en el sistema.");
      }
      // El modelo solo necesita saber que hay foto, no el nombre del archivo.
      for (const k of ["fotoPortada", "fotoLiving", "fotoDormitorio", "fotoCocina"] as const) {
        if (dto[k] && esFotoSubida(dto[k])) dto[k] = "cargada";
      }
      return { ...dto, costoMensualTotalClp: costoMensualTotalClp(dto), avisos };
    });
}
