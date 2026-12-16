import { describe, expect, it } from "vitest";
import { descargarFoto, FotoError } from "@/server/propiedades-foto";

describe("propiedades — descarga de fotos", () => {
  it("rechaza enlaces que no son https, sin salir a la red", async () => {
    await expect(descargarFoto("http://example.com/a.jpg")).rejects.toBeInstanceOf(FotoError);
    await expect(descargarFoto("file:///etc/passwd")).rejects.toBeInstanceOf(FotoError);
    await expect(descargarFoto("no es una url")).rejects.toBeInstanceOf(FotoError);
  });

  it("no se conecta a la red interna", async () => {
    await expect(descargarFoto("https://127.0.0.1/a.jpg")).rejects.toBeInstanceOf(FotoError);
  });
});
