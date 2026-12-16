import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { fechaHoraLocal } from "@/server/avisos/formato";
import { enviarCorreo } from "@/server/avisos/correo";
import { leerConfigAvisos } from "@/server/avisos/config";
import { liberarAviso, reservarAviso } from "@/server/avisos/dedupe";
import { getSettings } from "@/server/agenda/settings";

/**
 * Avisos al equipo por correo cuando pasa algo que pide a una persona. Se
 * llaman sin esperar su resultado: ninguno puede romper la cita ni el traspaso.
 */

async function enviarUnaVez(organizationId: string, clave: string, asunto: string, texto: string) {
  if (!leerConfigAvisos().activos) return;
  if (!(await reservarAviso(organizationId, clave))) return;
  const salio = await enviarCorreo(asunto, texto);
  if (!salio) await liberarAviso(organizationId, clave).catch(() => undefined);
}

export async function avisarVisitaAgendada(organizationId: string, bookingId: string): Promise<void> {
  try {
    const db = getDb();
    const [b] = await db
      .select({
        scheduledAt: schema.booking.scheduledAt,
        isTest: schema.booking.isTest,
        source: schema.booking.source,
        notes: schema.booking.notes,
        nombre: schema.contact.name,
        telefono: schema.contact.phone,
        identidad: schema.contact.waIdentity,
      })
      .from(schema.booking)
      .leftJoin(schema.contact, eq(schema.contact.id, schema.booking.contactId))
      .where(and(eq(schema.booking.organizationId, organizationId), eq(schema.booking.id, bookingId)))
      .limit(1);
    if (!b || b.isTest) return;
    const tz = (await getSettings(organizationId)).timezone;
    const cuando = fechaHoraLocal(b.scheduledAt, tz);
    await enviarUnaVez(
      organizationId,
      `visita:${bookingId}`,
      `Visita agendada: ${b.nombre ?? "cliente"} — ${cuando}`,
      [
        `Se agendó una visita${b.source === "ai" ? " (la agendó el asistente)" : ""}.`,
        "",
        `Cliente: ${b.nombre ?? "sin nombre"}`,
        `Contacto: ${b.telefono ?? b.identidad ?? "—"}`,
        `Cuándo: ${cuando}`,
        b.notes ? `Notas: ${b.notes}` : "",
      ]
        .filter((l) => l !== "")
        .join("\n")
    );
  } catch (err) {
    console.error("[avisos] aviso de visita falló:", err instanceof Error ? err.message : err);
  }
}

export async function avisarDerivacion(
  organizationId: string,
  conversationId: string,
  motivo: string | null
): Promise<void> {
  try {
    const db = getDb();
    const [c] = await db
      .select({
        handoffAt: schema.conversation.handoffAt,
        isTest: schema.conversation.isTest,
        nombre: schema.contact.name,
        telefono: schema.contact.phone,
        identidad: schema.contact.waIdentity,
      })
      .from(schema.conversation)
      .innerJoin(schema.contact, eq(schema.contact.id, schema.conversation.contactId))
      .where(and(eq(schema.conversation.organizationId, organizationId), eq(schema.conversation.id, conversationId)))
      .limit(1);
    if (!c || c.isTest) return;
    // Una clave por pasada de la IA a una persona: si la conversación vuelve a
    // derivarse más tarde, el handoffAt distinto la hace un aviso nuevo.
    const marca = c.handoffAt ? c.handoffAt.getTime() : Date.now();
    await enviarUnaVez(
      organizationId,
      `derivacion:${conversationId}:${marca}`,
      `Un cliente necesita a una persona: ${c.nombre}`,
      [
        "El asistente pasó esta conversación a una persona.",
        "",
        `Cliente: ${c.nombre}`,
        `Contacto: ${c.telefono ?? c.identidad}`,
        `Motivo: ${motivo ?? "no indicado"}`,
        "",
        "Entra a la Bandeja de Vocero para continuar la conversación.",
      ].join("\n")
    );
  } catch (err) {
    console.error("[avisos] aviso de derivación falló:", err instanceof Error ? err.message : err);
  }
}
