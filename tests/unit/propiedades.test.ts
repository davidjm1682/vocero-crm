import { describe, expect, it } from "vitest";
import { costoMensualTotalClp, normalizarTexto } from "@/lib/propiedades";
import { propiedadSchema } from "@/server/propiedades";

describe("propiedades — lo puro", () => {
  it("normaliza comunas sin acentos ni mayúsculas", () => {
    expect(normalizarTexto(" Ñuñoa ")).toBe(normalizarTexto("nunoa"));
    expect(normalizarTexto("Providencia")).toBe("providencia");
  });

  it("suma arriendo y gastos comunes solo en pesos", () => {
    expect(
      costoMensualTotalClp({ operacion: "arriendo", precio: 550000, moneda: "CLP", gastosComunes: 60000 })
    ).toBe(610000);
  });

  it("no inventa el total sin gastos comunes, en UF ni en ventas", () => {
    expect(costoMensualTotalClp({ operacion: "arriendo", precio: 550000, moneda: "CLP", gastosComunes: null })).toBeNull();
    expect(costoMensualTotalClp({ operacion: "arriendo", precio: 15, moneda: "UF", gastosComunes: 50000 })).toBeNull();
    expect(costoMensualTotalClp({ operacion: "venta", precio: 4000, moneda: "UF", gastosComunes: 50000 })).toBeNull();
  });

  it("valida el formulario: fotos solo http(s) y campos obligatorios", () => {
    const base = { nombre: "Depto", operacion: "arriendo", tipo: "Departamento", comuna: "Ñuñoa", precio: 500000 };
    expect(propiedadSchema.safeParse(base).success).toBe(true);
    expect(propiedadSchema.safeParse({ ...base, fotoPortada: "javascript:alert(1)" }).success).toBe(false);
    expect(propiedadSchema.safeParse({ ...base, fotoPortada: "https://x.cl/a.jpg" }).success).toBe(true);
    expect(propiedadSchema.safeParse({ ...base, comuna: "" }).success).toBe(false);
    expect(propiedadSchema.safeParse({ ...base, precio: -1 }).success).toBe(false);
  });
});
