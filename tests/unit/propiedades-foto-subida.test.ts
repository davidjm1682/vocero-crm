import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ archivos: new Map<string, Buffer>() }));
vi.mock("@/lib/storage/medios", () => ({
  guardarMedia: async (org: string, id: string, data: Buffer) => {
    m.archivos.set(`${org}/${id}`, data);
    return `${org}/${id}`;
  },
  leerMedia: async (org: string, id: string) => {
    const b = m.archivos.get(`${org}/${id}`);
    if (!b) throw new Error("ENOENT");
    return b;
  },
}));

import { FotoError, guardarFotoSubida, obtenerFoto } from "@/server/propiedades-foto";

const JPG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1]);

describe("fotos de propiedades subidas desde el computador", () => {
  beforeEach(() => m.archivos.clear());

  it("guarda JPEG y PNG y las devuelve tal cual", async () => {
    for (const [data, mimeType] of [[JPG, "image/jpeg"], [PNG, "image/png"]] as const) {
      const ref = await guardarFotoSubida("org_1", data);
      expect(ref).toMatch(/^archivo:propfoto_[a-f0-9-]+\.(jpg|png)$/);
      expect(await obtenerFoto("org_1", ref)).toEqual({ data, mimeType });
    }
  });

  it("rechaza lo que no es una foto, aunque diga serlo", async () => {
    await expect(guardarFotoSubida("org_1", Buffer.from("<svg/>"))).rejects.toBeInstanceOf(FotoError);
    expect(m.archivos.size).toBe(0);
  });

  it("rechaza fotos de más de 5 MB", async () => {
    const enorme = Buffer.concat([JPG, Buffer.alloc(5 * 1024 * 1024)]);
    await expect(guardarFotoSubida("org_1", enorme)).rejects.toThrow(/5 MB/);
  });

  it("un negocio no lee las fotos de otro ni sale de su carpeta", async () => {
    const ref = await guardarFotoSubida("org_1", JPG);
    await expect(obtenerFoto("org_2", ref)).rejects.toBeInstanceOf(FotoError);
    await expect(obtenerFoto("org_1", "archivo:../../etc/passwd")).rejects.toBeInstanceOf(FotoError);
  });
});
