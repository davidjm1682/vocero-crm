/**
 * Configuración de los avisos, leída del entorno. Todo opcional: sin SMTP o
 * sin destinatarios no sale ningún correo, y sin `AVISOS=on` no corre nada.
 */

export type ConfigAvisos = {
  activos: boolean;
  smtp: { host: string; port: number; user: string | null; pass: string | null; from: string } | null;
  destinatarios: string[];
  horasAntes: number;
  horaResumen: number;
};

function entero(raw: string | undefined, def: number, min: number, max: number): number {
  const n = Number(raw);
  return Number.isInteger(n) && n >= min && n <= max ? n : def;
}

export function leerConfigAvisos(env: Record<string, string | undefined> = process.env): ConfigAvisos {
  const activos = ["on", "true", "1"].includes((env.AVISOS ?? "").trim().toLowerCase());
  const host = (env.SMTP_HOST ?? "").trim();
  const destinatarios = (env.NOTIFY_EMAIL ?? "")
    .split(",")
    .map((d) => d.trim())
    .filter((d) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d));
  const user = (env.SMTP_USER ?? "").trim() || null;
  return {
    activos,
    smtp: host
      ? {
          host,
          port: entero(env.SMTP_PORT, 587, 1, 65535),
          user,
          pass: (env.SMTP_PASS ?? "") || null,
          from: (env.EMAIL_FROM ?? "").trim() || user || `avisos@${host}`,
        }
      : null,
    destinatarios,
    horasAntes: entero(env.REMINDER_HOURS_BEFORE, 3, 1, 48),
    horaResumen: entero(env.SUMMARY_HOUR, 8, 0, 23),
  };
}
