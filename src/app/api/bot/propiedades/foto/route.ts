import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/lib/db";
import { apiError, parseBody } from "@/lib/api";
import { requireBotKey, resolveInstanceOrg } from "@/server/bot/auth";
import { SendError, sendMediaMessage } from "@/server/inbox/send";
import { obtenerFoto, FotoError } from "@/server/propiedades-foto";

export const dynamic = "force-dynamic";

const cuerpo = z.object({
  conversationId: z.string().min(1),
  propiedadId: z.string().min(1),
  /** Qué foto mandar; sin la pedida, la principal. */
  ambiente: z.enum(["portada", "living", "dormitorio", "cocina"]).default("portada"),
});

const ETIQUETA = { portada: "", living: "Living", dormitorio: "Dormitorio", cocina: "Cocina" } as const;

/**
 * El cerebro pide mandar la foto de una propiedad del catálogo. Solo recibe
 * ids: el enlace sale de la base de datos, nunca del modelo. Si el ambiente no
 * tiene foto, manda la principal y lo dice en `ambiente`.
 * 404 `sin_foto`: la propiedad no tiene ninguna foto cargada.
 */
export async function POST(req: Request) {
  const denied = requireBotKey(req);
  if (denied) return denied;
  const organizationId = await resolveInstanceOrg();
  if (!organizationId) return apiError(409, "no_org", "La instancia aún no tiene organización");
  const body = await parseBody(req, cuerpo);
  if (!body.ok) return body.response;

  const db = getDb();
  const [conv] = await db
    .select({ aiEnabled: schema.conversation.aiEnabled, handoffAt: schema.conversation.handoffAt })
    .from(schema.conversation)
    .where(and(eq(schema.conversation.organizationId, organizationId), eq(schema.conversation.id, body.data.conversationId)))
    .limit(1);
  if (!conv) return apiError(404, "not_found", "Conversación no encontrada");
  if (!conv.aiEnabled || conv.handoffAt) {
    return apiError(409, "ai_paused", "La IA está en pausa en esta conversación");
  }

  const [p] = await db
    .select()
    .from(schema.propiedad)
    .where(and(eq(schema.propiedad.organizationId, organizationId), eq(schema.propiedad.id, body.data.propiedadId), eq(schema.propiedad.disponible, true)))
    .limit(1);
  if (!p) return apiError(404, "propiedad_no_existe", "La propiedad no existe o no está disponible");

  const porAmbiente = {
    portada: p.fotoPortada,
    living: p.fotoLiving,
    dormitorio: p.fotoDormitorio,
    cocina: p.fotoCocina,
  } as const;
  let ambiente = body.data.ambiente;
  let enlace = porAmbiente[ambiente];
  if (!enlace) {
    ambiente = "portada";
    enlace = p.fotoPortada ?? p.fotoLiving ?? p.fotoDormitorio ?? p.fotoCocina;
  }
  if (!enlace) return apiError(404, "sin_foto", "La propiedad no tiene fotos cargadas");

  try {
    const foto = await obtenerFoto(organizationId, enlace);
    const caption = ETIQUETA[ambiente] ? `${ETIQUETA[ambiente]} - ${p.nombre}` : p.nombre;
    const r = await sendMediaMessage({
      conversationId: body.data.conversationId,
      organizationId,
      file: { data: foto.data, mimeType: foto.mimeType },
      caption,
      aiGenerated: true,
    });
    return Response.json({ messageId: r.messageId, ambiente });
  } catch (err) {
    if (err instanceof FotoError) return apiError(422, "foto_invalida", err.message);
    if (err instanceof SendError) {
      if (err.code === "window_closed") return apiError(409, "window_closed", err.message);
      if (err.code === "sandbox_violation") return apiError(409, "sandbox_violation", err.message);
      return apiError(502, err.code, err.message);
    }
    throw err;
  }
}
