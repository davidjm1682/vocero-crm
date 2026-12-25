import { apiError, withAuth } from "@/lib/api";
import { PREFIJO_ARCHIVO } from "@/lib/fotos-propiedad";
import { obtenerFoto } from "@/server/propiedades-foto";

export const dynamic = "force-dynamic";

/** La miniatura de una foto subida, solo para el equipo del negocio. */
export const GET = withAuth(async (session, _req: Request, ctx: { params: Promise<{ nombre: string }> }) => {
  const { nombre } = await ctx.params;
  const foto = await obtenerFoto(session.organizationId, `${PREFIJO_ARCHIVO}${nombre}`).catch(() => null);
  if (!foto) return apiError(404, "not_found", "Foto no encontrada");
  return new Response(new Uint8Array(foto.data), {
    headers: {
      "content-type": foto.mimeType,
      "x-content-type-options": "nosniff",
      "cache-control": "private, max-age=86400",
    },
  });
});
