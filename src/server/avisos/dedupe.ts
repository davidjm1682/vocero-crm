import { getDb, schema } from "@/lib/db";
import { newId } from "@/lib/db/ids";

/**
 * El cerrojo de los avisos: true si esta clave se reservó ahora (hay que
 * mandar el aviso), false si ya estaba reservada (otro lo mandó). Reservar
 * ANTES de enviar evita el doble aviso; si el envío falla se libera con
 * `liberarAviso` para que el siguiente barrido reintente.
 */
export async function reservarAviso(organizationId: string, clave: string): Promise<boolean> {
  const filas = await getDb()
    .insert(schema.avisoEnviado)
    .values({ id: newId("avisoEnviado"), organizationId, clave })
    .onConflictDoNothing()
    .returning({ id: schema.avisoEnviado.id });
  return filas.length > 0;
}

export async function liberarAviso(organizationId: string, clave: string): Promise<void> {
  const { and, eq } = await import("drizzle-orm");
  await getDb()
    .delete(schema.avisoEnviado)
    .where(and(eq(schema.avisoEnviado.organizationId, organizationId), eq(schema.avisoEnviado.clave, clave)));
}
