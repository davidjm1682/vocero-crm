import { z } from "zod";
import { apiError } from "@/lib/api";
import { requireBotKey, resolveInstanceOrg } from "@/server/bot/auth";
import { MONEDAS, OPERACIONES, TIPOS, normalizarTexto } from "@/lib/propiedades";
import { buscarPropiedades } from "@/server/propiedades";

export const dynamic = "force-dynamic";

const numero = z.coerce.number().int().min(0).max(2_000_000_000);

const consulta = z.object({
  id: z.string().min(1).max(64).optional(),
  operacion: z.enum(OPERACIONES).optional(),
  comuna: z.string().trim().min(1).max(80).optional(),
  tipo: z.string().trim().optional(),
  precio_max: numero.optional(),
  moneda: z.enum(MONEDAS).optional(),
  dormitorios_min: numero.optional(),
  limite: numero.optional(),
});

/**
 * Búsqueda de propiedades para un cerebro externo (solo lectura).
 * GET /api/bot/propiedades?operacion=arriendo&comuna=Ñuñoa&precio_max=600000&moneda=CLP
 *
 * Solo devuelve las propiedades marcadas como disponibles. Cada una trae
 * `costoMensualTotalClp` (arriendo + gastos comunes, calculado aquí) y
 * `avisos` con lo que el agente no debe asumir. Si no hay resultados,
 * devuelve la lista vacía: el agente debe decirlo con honestidad.
 */
export async function GET(req: Request) {
  const denied = requireBotKey(req);
  if (denied) return denied;

  const organizationId = await resolveInstanceOrg();
  if (!organizationId) {
    return apiError(409, "no_org", "La instancia aún no tiene organización");
  }

  const crudo = Object.fromEntries(new URL(req.url).searchParams.entries());
  const parsed = consulta.safeParse(crudo);
  if (!parsed.success) {
    return apiError(422, "invalid", parsed.error.issues[0]?.message ?? "Consulta inválida");
  }
  const q = parsed.data;
  // El modelo puede escribir «departamento» o «Depto»: se acepta lo que se reconoce.
  const tipoNorm = q.tipo ? normalizarTexto(q.tipo) : null;
  const tipo = tipoNorm
    ? TIPOS.find((t) => normalizarTexto(t) === tipoNorm) ??
      (tipoNorm.startsWith("depto") ? "Departamento" : undefined)
    : undefined;

  const propiedades = await buscarPropiedades(organizationId, {
    id: q.id,
    operacion: q.operacion,
    comuna: q.comuna,
    tipo,
    // Un tope sin moneda no se puede comparar: se ignora en vez de adivinar.
    precioMax: q.precio_max || undefined,
    moneda: q.moneda,
    dormitoriosMin: q.dormitorios_min || undefined,
    limite: q.limite,
  });
  return Response.json({ propiedades, total: propiedades.length });
}
