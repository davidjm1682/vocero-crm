import { describe, expect, it } from "vitest";
import { leerConfigAvisos } from "@/server/avisos/config";
import { diaLocal, horaDelDia, textoRecordatorio } from "@/server/avisos/formato";

describe("avisos — configuración", () => {
  it("sin AVISOS=on no hay nada activo", () => {
    expect(leerConfigAvisos({}).activos).toBe(false);
    expect(leerConfigAvisos({ AVISOS: "off" }).activos).toBe(false);
    expect(leerConfigAvisos({ AVISOS: "on" }).activos).toBe(true);
  });

  it("sin SMTP_HOST no hay transporte, y los correos inválidos se descartan", () => {
    const c = leerConfigAvisos({ AVISOS: "on", NOTIFY_EMAIL: "a@b.cl, malo, c@d.cl" });
    expect(c.smtp).toBeNull();
    expect(c.destinatarios).toEqual(["a@b.cl", "c@d.cl"]);
  });

  it("valores por defecto y topes de las horas", () => {
    const c = leerConfigAvisos({ AVISOS: "on", SMTP_HOST: "smtp.gmail.com", SMTP_USER: "x@y.cl", REMINDER_HOURS_BEFORE: "99", SUMMARY_HOUR: "abc" });
    expect(c.horasAntes).toBe(3);
    expect(c.horaResumen).toBe(8);
    expect(c.smtp).toMatchObject({ host: "smtp.gmail.com", port: 587, from: "x@y.cl" });
  });
});

describe("avisos — textos y horas", () => {
  it("usa la zona horaria del negocio", () => {
    const d = new Date("2026-12-16T11:30:00Z"); // 08:30 en Santiago (verano, UTC-3)
    expect(horaDelDia(d, "America/Santiago")).toBe(8);
    expect(diaLocal(d, "America/Santiago")).toBe("2026-12-16");
    expect(diaLocal(new Date("2026-12-16T01:00:00Z"), "America/Santiago")).toBe("2026-12-15");
  });

  it("el recordatorio saluda por el primer nombre y ofrece cambiar la visita", () => {
    const t = textoRecordatorio("María José Pérez", new Date("2026-12-16T13:00:00Z"), "America/Santiago");
    expect(t).toContain("Hola María 👋");
    expect(t).toContain("10:00");
    expect(t).toContain("responde este mensaje");
  });
});
