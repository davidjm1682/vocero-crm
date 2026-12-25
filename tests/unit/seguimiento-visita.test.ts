import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  visitas: [] as Record<string, unknown>[],
  aprobada: true,
  reservadas: new Set<string>(),
  enviados: [] as { variables: string[] }[],
}));

vi.mock("@/lib/db", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/db")>();
  const cadena = () => {
    let tabla: unknown;
    const c = {
      from: (t: unknown) => ((tabla = t), c),
      leftJoin: () => c,
      where: () => c,
      orderBy: () => c,
      limit: async () =>
        tabla === real.schema.booking ? m.visitas : m.aprobada ? [{ id: "tpl_1" }] : [],
    };
    return c;
  };
  return { ...real, getDb: () => ({ select: cadena }) };
});
vi.mock("@/server/agenda/settings", () => ({ getSettings: async () => ({ timezone: "America/Santiago" }) }));
vi.mock("@/server/avisos/config", () => ({ leerConfigAvisos: () => ({ activos: true }) }));
vi.mock("@/server/avisos/dedupe", () => ({
  reservarAviso: async (_o: string, clave: string) =>
    m.reservadas.has(clave) ? false : (m.reservadas.add(clave), true),
}));
vi.mock("@/server/whatsapp/templates", () => ({
  sendTemplate: async (i: { variables: string[] }) => void m.enviados.push(i),
}));

import { seguimientos } from "@/server/avisos/seguimiento";

const MEDIODIA = new Date("2026-12-28T15:00:00Z"); // 12:00 en Santiago
const NOCHE = new Date("2026-12-29T01:00:00Z"); // 22:00 en Santiago

describe("seguimiento tras la visita", () => {
  beforeEach(() => {
    process.env.SEGUIMIENTO_TEMPLATE = "seguimiento_visita";
    m.visitas = [{ id: "bk_1", organizationId: "org_1", conversationId: "cv_1", nombre: "Ana Pérez", propiedad: "Casa en\nLa Reina" }];
    m.aprobada = true;
    m.reservadas.clear();
    m.enviados = [];
  });
  afterEach(() => void delete process.env.SEGUIMIENTO_TEMPLATE);

  it("envía una sola vez, con el primer nombre y la propiedad en una línea", async () => {
    expect(await seguimientos(MEDIODIA)).toBe(1);
    expect(await seguimientos(MEDIODIA)).toBe(0);
    expect(m.enviados.map((e) => e.variables)).toEqual([["Ana", "Casa en La Reina"]]);
  });

  it("sin propiedad dice «la propiedad»", async () => {
    m.visitas[0]!.propiedad = null;
    await seguimientos(MEDIODIA);
    expect(m.enviados[0]!.variables[1]).toBe("la propiedad");
  });

  it("de noche espera, sin gastar el envío", async () => {
    expect(await seguimientos(NOCHE)).toBe(0);
    expect(m.reservadas.size).toBe(0);
  });

  it("sin plantilla aprobada no reserva, para enviarlo cuando la aprueben", async () => {
    m.aprobada = false;
    expect(await seguimientos(MEDIODIA)).toBe(0);
    expect(m.reservadas.size).toBe(0);
  });

  it("apagado si no hay plantilla configurada", async () => {
    delete process.env.SEGUIMIENTO_TEMPLATE;
    expect(await seguimientos(MEDIODIA)).toBe(0);
  });
});
