import { apiError, withAuth } from "@/lib/api";
import { canConfigure } from "@/lib/auth/roles";
import { FotoError, guardarFotoSubida } from "@/server/propiedades-foto";

export const dynamic = "force-dynamic";

/** Sube la foto de una propiedad (multipart, campo `file`). */
export const POST = withAuth(async (session, req: Request) => {
  if (!canConfigure(session.role)) {
    return apiError(403, "forbidden", "Solo quien administra sube fotos");
  }
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return apiError(422, "invalid", "Falta la foto");
  // Antes de cargarlo entero en memoria.
  if (file.size > 5 * 1024 * 1024) return apiError(422, "foto_invalida", "La foto pesa más de 5 MB");
  try {
    const foto = await guardarFotoSubida(session.organizationId, Buffer.from(await file.arrayBuffer()));
    return Response.json({ foto }, { status: 201 });
  } catch (err) {
    if (err instanceof FotoError) return apiError(422, "foto_invalida", err.message);
    throw err;
  }
});
