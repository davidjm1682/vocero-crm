import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { textoRecordatorio } from "@/server/avisos/formato";
import { SendError, sendText } from "@/server/inbox/send";
import { sendTemplate } from "@/server/whatsapp/templates";

/**
 * Recordatorio de una visita al cliente. Dentro de la ventana de 24 h sale como
 * texto libre; fuera de ella WhatsApp solo admite una plantilla aprobada.
 *
 * La plantilla se busca por nombre (`REMINDER_TEMPLATE`, por defecto
 * `recordatorio_visita`) y se le pasan, en orden: {{1}} nombre, {{2}} fecha,
 * {{3}} hora.
 */
export async function enviarRecordatorio(v: {
  organizationId: string;
  conversationId: string;
  nombre: string;
  cuando: Date;
  timezone: string;
  propiedad?: string | null;
}): Promise<"texto" | "plantilla"> {
  try {
    await sendText({
      conversationId: v.conversationId,
      organizationId: v.organizationId,
      text: textoRecordatorio(v.nombre, v.cuando, v.timezone, v.propiedad),
      aiGenerated: true,
    });
    return "texto";
  } catch (err) {
    if (!(err instanceof SendError) || err.code !== "window_closed") throw err;
  }

  const nombrePlantilla = process.env.REMINDER_TEMPLATE?.trim() || "recordatorio_visita";
  const [plantilla] = await getDb()
    .select({ id: schema.template.id })
    .from(schema.template)
    .where(
      and(
        eq(schema.template.organizationId, v.organizationId),
        eq(schema.template.name, nombrePlantilla),
        eq(schema.template.status, "approved")
      )
    )
    .limit(1);
  if (!plantilla) {
    throw new Error(
      `la ventana de 24 h está cerrada y no hay una plantilla aprobada llamada «${nombrePlantilla}»`
    );
  }

  const formato = (opciones: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat("es-CL", { timeZone: v.timezone, ...opciones }).format(v.cuando);
  await sendTemplate({
    organizationId: v.organizationId,
    conversationId: v.conversationId,
    templateId: plantilla.id,
    variables: [
      v.nombre.trim().split(/\s+/)[0] || "cliente",
      formato({ weekday: "long", day: "numeric", month: "long" }),
      formato({ hour: "2-digit", minute: "2-digit", hour12: false }),
    ],
  });
  return "plantilla";
}
