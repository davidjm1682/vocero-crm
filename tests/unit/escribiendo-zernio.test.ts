import { beforeEach, describe, expect, it, vi } from "vitest";

const estado = vi.hoisted(() => ({
  meta: null as unknown,
  zernio: null as unknown,
  filas: [] as unknown[],
  graph: vi.fn(),
  fetch: vi.fn(),
}));

vi.mock("@/lib/db", async (orig) => {
  const real = await orig<typeof import("@/lib/db")>();
  const cadena: Record<string, unknown> = {};
  for (const m of ["select", "from", "where", "orderBy"]) cadena[m] = () => cadena;
  cadena.limit = async () => estado.filas;
  return { ...real, getDb: () => cadena };
});
vi.mock("@/lib/meta/client", async (orig) => ({
  ...(await orig<typeof import("@/lib/meta/client")>()),
  graphRequest: estado.graph,
}));
vi.mock("@/server/whatsapp/credentials", () => ({
  getCredentialsByOrg: async () => estado.meta,
}));
vi.mock("@/server/whatsapp-zernio/credentials", () => ({
  getWhatsappZernioCredentialsByOrg: async () => estado.zernio,
}));
vi.mock("@/server/zernio", () => ({ zernioFetch: estado.fetch }));

import { mostrarEscribiendo } from "@/server/whatsapp/escribiendo";

const conv = { id: "conv_1", isTest: false, channel: "whatsapp" as const };

describe("escribiendo… por Zernio", () => {
  beforeEach(() => {
    estado.meta = null;
    estado.zernio = { token: "sk_test", accountRef: "acc_1", status: "connected" };
    estado.filas = [{ waMessageId: "wamid.1", threadRef: "hilo_1" }];
    estado.graph.mockReset();
    estado.fetch.mockReset().mockResolvedValue({ success: true });
  });

  it("llama al endpoint de typing de la conversación en Zernio", async () => {
    expect(await mostrarEscribiendo("org_1", conv)).toEqual({ ok: true });
    expect(estado.fetch).toHaveBeenCalledWith(
      "/inbox/conversations/hilo_1/typing",
      expect.objectContaining({ method: "POST", token: "sk_test", body: { accountId: "acc_1" } })
    );
    expect(estado.graph).not.toHaveBeenCalled();
  });

  it("con Meta directo sigue yendo a Meta", async () => {
    estado.meta = { phoneNumberId: "pn_1", token: "t" };
    expect(await mostrarEscribiendo("org_1", conv)).toEqual({ ok: true });
    expect(estado.graph).toHaveBeenCalledOnce();
    expect(estado.fetch).not.toHaveBeenCalled();
  });

  it("si Zernio contesta success:false lo reporta", async () => {
    estado.fetch.mockResolvedValue({ success: false });
    expect(await mostrarEscribiendo("org_1", conv)).toEqual({ ok: false, reason: "meta_error" });
  });

  it("sin ninguna conexión", async () => {
    estado.zernio = null;
    expect(await mostrarEscribiendo("org_1", conv)).toEqual({ ok: false, reason: "no_connection" });
  });
});
