import { describe, expect, it } from "vitest";
import { destinoPorVisita } from "@/server/agenda/etapa-destino";

const nombres = ["Nuevo", "En conversación", "Interesado", "Visita agendada", "Visita realizada", "Reserva"];
const stages = [
  ...nombres.map((name, i) => ({ id: `s${i}`, name, position: i, kind: "open" as const })),
  { id: "won", name: "Cliente", position: 6, kind: "won" as const },
];

describe("etapa del lead según la visita", () => {
  it("al agendar salta directo a «Visita agendada» desde cualquier etapa anterior", () => {
    expect(destinoPorVisita(stages, "s0", "agendada")).toBe("s3");
  });

  it("una segunda visita no empuja al lead más allá", () => {
    expect(destinoPorVisita(stages, "s3", "agendada")).toBeNull();
    expect(destinoPorVisita(stages, "s4", "agendada")).toBeNull();
    expect(destinoPorVisita(stages, "won", "agendada")).toBeNull();
  });

  it("al marcar realizada pasa a «Visita realizada», nunca hacia atrás", () => {
    expect(destinoPorVisita(stages, "s3", "realizada")).toBe("s4");
    expect(destinoPorVisita(stages, "s5", "realizada")).toBeNull();
  });

  it("sin esas etapas se comporta como antes", () => {
    const genericas = stages.filter((s) => !s.name.startsWith("Visita"));
    expect(destinoPorVisita(genericas, "s0", "agendada")).toBe("s1");
    expect(destinoPorVisita(genericas, "s0", "realizada")).toBeNull();
  });

  it("reconoce el nombre sin importar mayúsculas ni espacios", () => {
    const otras = stages.map((s) => (s.id === "s3" ? { ...s, name: " VISITA AGENDADA " } : s));
    expect(destinoPorVisita(otras, "s0", "agendada")).toBe("s3");
  });
});
