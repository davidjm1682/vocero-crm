import { conSesion } from "@/server/http/compartido";
import { apiError, parseBody } from "@/lib/api";
import { canConfigure } from "@/lib/auth/roles";
import {
  crearPropiedad,
  listarPropiedades,
  PropiedadError,
  propiedadSchema,
} from "@/server/propiedades";

/** Catálogo de propiedades: lo ve el equipo, lo edita quien configura. */
export const GET = conSesion(async (session) => {
  return Response.json({
    propiedades: await listarPropiedades(session.organizationId),
    puedeEditar: canConfigure(session.role),
  });
});

export const POST = conSesion(async (session, req: Request) => {
  if (!canConfigure(session.role)) {
    return apiError(403, "forbidden", "Solo quien administra crea propiedades");
  }
  const body = await parseBody(req, propiedadSchema);
  if (!body.ok) return body.response;
  try {
    const propiedad = await crearPropiedad(session.organizationId, body.data);
    return Response.json({ propiedad }, { status: 201 });
  } catch (err) {
    if (err instanceof PropiedadError) return apiError(err.status, err.code, err.message);
    throw err;
  }
});
