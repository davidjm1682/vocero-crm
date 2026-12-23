import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  filas: [] as unknown[],
  sendText: vi.fn(),
  sendTemplate: vi.fn(),
}));

vi.mock("@/lib/db", async (orig) => {
  const real = await orig<typeof import("@/lib/db")>();
  const cadena: Record<string, unknown> = {};
  for (const k of ["select", "from", "where", "orderBy"]) cadena[k] = () => cadena;
  cadena.limit = async () => m.filas;
  return { ...real, getDb: () => cadena };
});
vi.mock("@/server/inbox/send", async (orig) => ({
  ...(await orig<typeof import("@/server/inbox/send")>()),
  sendText: m.sendText,
}));
vi.mock("@/server/whatsapp/templates", () => ({ sendTemplate: m.sendTemplate }));

import { SendError } from "@/server/inbox/send";
import { enviarRecordatorio } from "@/server/avisos/recordatorio";

const visita = {
  organizationId: "org_1",
  conversationId: "conv_1",
  nombre: "María José Pérez",
  cuando: new Date("2026-12-16T13:00:00Z"),
  timezone: "America/Santiago",
};

describe("recordatorio de visita", () => {
  beforeEach(() => {
    m.filas = [{ id: "tpl_1" }];
    m.sendText.mockReset().mockResolvedValue({});
    m.sendTemplate.mockReset().mockResolvedValue({});
  });

  it("con la ventana abierta manda texto libre y no gasta plantilla", async () => {
    expect(await enviarRecordatorio(visita)).toBe("texto");
    expect(m.sendTemplate).not.toHaveBeenCalled();
  });

  it("con la ventana cerrada manda la plantilla con nombre, fecha y hora", async () => {
    m.sendText.mockRejectedValue(new SendError("window_closed", "cerrada"));
    expect(await enviarRecordatorio(visita)).toBe("plantilla");
    const args = m.sendTemplate.mock.calls[0]![0];
    expect(args).toMatchObject({ organizationId: "org_1", conversationId: "conv_1", templateId: "tpl_1" });
    expect(args.variables[0]).toBe("María");
    expect(args.variables[1]).toMatch(/16 de diciembre/);
    expect(args.variables[2]).toBe("10:00");
  });

  it("sin plantilla aprobada lo dice", async () => {
    m.sendText.mockRejectedValue(new SendError("window_closed", "cerrada"));
    m.filas = [];
    await expect(enviarRecordatorio(visita)).rejects.toThrow(/no hay una plantilla aprobada/);
  });

  it("un fallo que no es de ventana no intenta la plantilla", async () => {
    m.sendText.mockRejectedValue(new SendError("meta_unavailable", "caído"));
    await expect(enviarRecordatorio(visita)).rejects.toThrow("caído");
    expect(m.sendTemplate).not.toHaveBeenCalled();
  });

  it("nombra la propiedad cuando la visita la tiene", async () => {
    await enviarRecordatorio({ ...visita, propiedad: "Casa 3D2B en La Reina" });
    expect(m.sendText.mock.calls[0]![0].text).toContain("visita a Casa 3D2B en La Reina,");
  });
});
