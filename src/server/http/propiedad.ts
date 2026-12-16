import { conSesion } from "@/server/http/compartido";
import { apiError, parseBody } from "@/lib/api";
import { canConfigure } from "@/lib/auth/roles";
import {
  borrarPropiedad,
  editarPropiedad,
  PropiedadError,
  propiedadSchema,
} from "@/server/propiedades";

type Params = { params: Promise<{ id: string }> };

export const PATCH = conSesion(async (session, req: Request, ctx: Params) => {
  if (!canConfigure(session.role)) {
    return apiError(403, "forbidden", "Solo quien administra edita propiedades");
  }
  const { id } = await ctx.params;
  const body = await parseBody(req, propiedadSchema);
  if (!body.ok) return body.response;
  try {
    return Response.json({ propiedad: await editarPropiedad(session.organizationId, id, body.data) });
  } catch (err) {
    if (err instanceof PropiedadError) return apiError(err.status, err.code, err.message);
    throw err;
  }
});

export const DELETE = conSesion(async (session, _req: Request, ctx: Params) => {
  if (!canConfigure(session.role)) {
    return apiError(403, "forbidden", "Solo quien administra borra propiedades");
  }
  const { id } = await ctx.params;
  try {
    await borrarPropiedad(session.organizationId, id);
    return new Response(null, { status: 204 });
  } catch (err) {
    if (err instanceof PropiedadError) return apiError(err.status, err.code, err.message);
    throw err;
  }
});
