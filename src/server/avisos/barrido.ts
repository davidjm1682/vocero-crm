import { and, asc, eq, gt, gte, isNotNull, lte, lt } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { getSettings } from "@/server/agenda/settings";
import { leerConfigAvisos } from "@/server/avisos/config";
import { enviarCorreo } from "@/server/avisos/correo";
import { liberarAviso, reservarAviso } from "@/server/avisos/dedupe";
import {
  diaLocal,
  fechaHoraLocal,
  horaDelDia,
  soloHoraLocal,
} from "@/server/avisos/formato";
import { enviarRecordatorio } from "@/server/avisos/recordatorio";
import { seguimientos } from "@/server/avisos/seguimiento";

/**
 * Trabajo en segundo plano de los avisos: recordatorio de visita al cliente y
 * resumen diario al equipo. In-process, como el resto (sin colas externas).
 * Cada aviso se reserva en `aviso_enviado` antes de salir: un reinicio o dos
 * barridos cruzados no lo duplican.
 */

const INTERVALO_MS = 5 * 60_000;
/** Margen tras agendar: una visita recién creada no recibe recordatorio al instante. */
const MARGEN_NUEVA_MS = 30 * 60_000;

export async function recordatorios(ahora = new Date()): Promise<number> {
  const cfg = leerConfigAvisos();
  if (!cfg.activos) return 0;
  const db = getDb();
  const hasta = new Date(ahora.getTime() + cfg.horasAntes * 3_600_000);
  const filas = await db
    .select({
      id: schema.booking.id,
      organizationId: schema.booking.organizationId,
      scheduledAt: schema.booking.scheduledAt,
      conversationId: schema.booking.conversationId,
      nombre: schema.contact.name,
      propiedad: schema.booking.propiedad,
    })
    .from(schema.booking)
    .leftJoin(schema.contact, eq(schema.contact.id, schema.booking.contactId))
    .where(
      and(
        eq(schema.booking.kind, "session"),
        eq(schema.booking.status, "agendada"),
        eq(schema.booking.isTest, false),
        isNotNull(schema.booking.conversationId),
        gt(schema.booking.scheduledAt, ahora),
        lte(schema.booking.scheduledAt, hasta),
        lt(schema.booking.createdAt, new Date(ahora.getTime() - MARGEN_NUEVA_MS))
      )
    )
    .orderBy(asc(schema.booking.scheduledAt))
    .limit(100);

  let enviados = 0;
  for (const f of filas) {
    const clave = `recordatorio:${f.id}`;
    if (!(await reservarAviso(f.organizationId, clave))) continue;
    try {
      const tz = (await getSettings(f.organizationId)).timezone;
      await enviarRecordatorio({
        organizationId: f.organizationId,
        conversationId: f.conversationId!,
        nombre: f.nombre ?? "",
        cuando: f.scheduledAt,
        timezone: tz,
        propiedad: f.propiedad,
      });
      enviados++;
    } catch (err) {
      // Ventana cerrada sin plantilla aprobada, u otro fallo de envío: el cliente no recibió
      // el recordatorio. Se avisa al equipo para que lo haga a mano; la clave
      // queda reservada para no insistir cada 5 minutos.
      const motivo = err instanceof Error ? err.message : "error de envío";
      console.error(`[avisos] recordatorio de ${f.id} no salió: ${motivo}`);
      const tz = (await getSettings(f.organizationId)).timezone;
      await enviarCorreo(
        `No se pudo recordar la visita a ${f.nombre ?? "un cliente"}`,
        `La visita de ${f.nombre ?? "un cliente"} es ${fechaHoraLocal(f.scheduledAt, tz)} y el recordatorio por WhatsApp no salió (${motivo}). Escríbele tú para confirmarla.`
      );
    }
  }
  return enviados;
}

export async function resumenDiario(ahora = new Date()): Promise<number> {
  const cfg = leerConfigAvisos();
  if (!cfg.activos) return 0;
  const db = getDb();
  const orgs = await db.select({ id: schema.organization.id, name: schema.organization.name }).from(schema.organization);
  let enviados = 0;
  for (const org of orgs) {
    const tz = (await getSettings(org.id)).timezone;
    const hora = horaDelDia(ahora, tz);
    // Solo en la hora configurada y las dos siguientes: arrancar el proceso a
    // las 17:00 no manda a esa hora el resumen «de la mañana».
    if (hora < cfg.horaResumen || hora > cfg.horaResumen + 2) continue;
    const dia = diaLocal(ahora, tz);
    const clave = `resumen:${dia}`;
    if (!(await reservarAviso(org.id, clave))) continue;

    const desde = new Date(ahora.getTime() - 24 * 3_600_000);
    const finDia = new Date(ahora.getTime() + 24 * 3_600_000);
    const visitas = await db
      .select({ at: schema.booking.scheduledAt, nombre: schema.contact.name })
      .from(schema.booking)
      .leftJoin(schema.contact, eq(schema.contact.id, schema.booking.contactId))
      .where(
        and(
          eq(schema.booking.organizationId, org.id),
          eq(schema.booking.kind, "session"),
          eq(schema.booking.status, "agendada"),
          eq(schema.booking.isTest, false),
          gte(schema.booking.scheduledAt, ahora),
          lte(schema.booking.scheduledAt, finDia)
        )
      )
      .orderBy(asc(schema.booking.scheduledAt));
    const derivadas = await db
      .select({ nombre: schema.contact.name, motivo: schema.conversation.handoffReason, at: schema.conversation.handoffAt })
      .from(schema.conversation)
      .innerJoin(schema.contact, eq(schema.contact.id, schema.conversation.contactId))
      .where(
        and(
          eq(schema.conversation.organizationId, org.id),
          eq(schema.conversation.isTest, false),
          eq(schema.conversation.aiEnabled, false),
          gte(schema.conversation.handoffAt, new Date(ahora.getTime() - 7 * 24 * 3_600_000))
        )
      )
      .orderBy(asc(schema.conversation.handoffAt))
      .limit(30);
    const nuevos = await db
      .select({ nombre: schema.contact.name })
      .from(schema.contact)
      .where(and(eq(schema.contact.organizationId, org.id), gte(schema.contact.createdAt, desde)));

    const lineas = [
      `Resumen de ${org.name} — ${dia}`,
      "",
      `Visitas en las próximas 24 horas: ${visitas.length}`,
      ...visitas.map((v) => `  • ${soloHoraLocal(v.at, tz)} — ${v.nombre ?? "cliente"}`),
      "",
      `Clientes nuevos en las últimas 24 horas: ${nuevos.length}`,
      "",
      `Conversaciones que esperan a una persona (últimos 7 días): ${derivadas.length}`,
      ...derivadas.map((d) => `  • ${d.nombre} — ${d.motivo ?? "sin motivo"}`),
    ];
    const salio = await enviarCorreo(`Resumen diario — ${org.name} — ${dia}`, lineas.join("\n"));
    if (salio) enviados++;
    else await liberarAviso(org.id, clave).catch(() => undefined);
  }
  return enviados;
}

async function pasada(): Promise<void> {
  try {
    await recordatorios();
    await resumenDiario();
    await seguimientos();
  } catch (err) {
    console.error("[avisos] la pasada falló:", err instanceof Error ? err.message : err);
  }
}

const g = globalThis as unknown as { __avisosTimer?: ReturnType<typeof setInterval> };

export function iniciarAvisos(): void {
  if (!leerConfigAvisos().activos || g.__avisosTimer) return;
  g.__avisosTimer = setInterval(() => void pasada(), INTERVALO_MS);
  g.__avisosTimer.unref?.();
  console.log("[avisos] activos: recordatorios de visita y resumen diario");
  void pasada();
}
