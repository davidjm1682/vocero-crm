import { and, asc, eq, gte, isNotNull, lte } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { getSettings } from "@/server/agenda/settings";
import { leerConfigAvisos } from "@/server/avisos/config";
import { reservarAviso } from "@/server/avisos/dedupe";
import { horaDelDia } from "@/server/avisos/formato";
import { sendTemplate } from "@/server/whatsapp/templates";

/**
 * Pregunta al cliente cómo le fue en la visita. Sale solo si alguien la marcó
 * «Realizada», así nunca le llega a quien no asistió. Siempre como plantilla:
 * lleva botones de respuesta. Apagado mientras no haya `SEGUIMIENTO_TEMPLATE`.
 */

const ESPERA_MS = 2 * 3_600_000;
/** Pasado este plazo ya no se pregunta: una visita vieja no se revive. */
const VENCE_MS = 48 * 3_600_000;
const DESDE_HORA = 9;
const HASTA_HORA = 20;

export async function seguimientos(ahora = new Date()): Promise<number> {
  const nombrePlantilla = process.env.SEGUIMIENTO_TEMPLATE?.trim();
  if (!nombrePlantilla || !leerConfigAvisos().activos) return 0;
  const db = getDb();
  const filas = await db
    .select({
      id: schema.booking.id,
      organizationId: schema.booking.organizationId,
      conversationId: schema.booking.conversationId,
      nombre: schema.contact.name,
      propiedad: schema.booking.propiedad,
    })
    .from(schema.booking)
    .leftJoin(schema.contact, eq(schema.contact.id, schema.booking.contactId))
    .where(
      and(
        eq(schema.booking.kind, "session"),
        eq(schema.booking.status, "realizada"),
        eq(schema.booking.isTest, false),
        isNotNull(schema.booking.conversationId),
        lte(schema.booking.realizadaAt, new Date(ahora.getTime() - ESPERA_MS)),
        gte(schema.booking.realizadaAt, new Date(ahora.getTime() - VENCE_MS))
      )
    )
    .orderBy(asc(schema.booking.realizadaAt))
    .limit(100);

  let enviados = 0;
  for (const f of filas) {
    const hora = horaDelDia(ahora, (await getSettings(f.organizationId)).timezone);
    if (hora < DESDE_HORA || hora >= HASTA_HORA) continue;
    const [plantilla] = await db
      .select({ id: schema.template.id })
      .from(schema.template)
      .where(
        and(
          eq(schema.template.organizationId, f.organizationId),
          eq(schema.template.name, nombrePlantilla),
          eq(schema.template.status, "approved")
        )
      )
      .limit(1);
    // Sin reservar: si Meta aprueba la plantilla más tarde, todavía sale.
    if (!plantilla) continue;
    if (!(await reservarAviso(f.organizationId, `seguimiento:${f.id}`))) continue;
    try {
      await sendTemplate({
        organizationId: f.organizationId,
        conversationId: f.conversationId!,
        templateId: plantilla.id,
        variables: [
          f.nombre?.trim().split(/\s+/)[0] || "cliente",
          // WhatsApp no admite saltos de línea dentro de una variable.
          f.propiedad?.replace(/\s+/g, " ").trim() || "la propiedad",
        ],
      });
      enviados++;
    } catch (err) {
      const motivo = err instanceof Error ? err.message : "error de envío";
      console.error(`[avisos] seguimiento de ${f.id} no salió: ${motivo}`);
    }
  }
  return enviados;
}
