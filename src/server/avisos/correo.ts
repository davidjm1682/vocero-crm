import nodemailer from "nodemailer";
import { leerConfigAvisos } from "@/server/avisos/config";

/**
 * Manda un correo al equipo. Nunca lanza: un aviso que falla no puede romper
 * una cita ni un traspaso. Devuelve si salió.
 */
export async function enviarCorreo(asunto: string, texto: string): Promise<boolean> {
  const c = leerConfigAvisos();
  if (!c.activos || !c.smtp || c.destinatarios.length === 0) return false;
  try {
    const transporte = nodemailer.createTransport({
      host: c.smtp.host,
      port: c.smtp.port,
      secure: c.smtp.port === 465,
      auth: c.smtp.user && c.smtp.pass ? { user: c.smtp.user, pass: c.smtp.pass } : undefined,
      connectionTimeout: 10_000,
      socketTimeout: 15_000,
    });
    await transporte.sendMail({
      from: c.smtp.from,
      to: c.destinatarios.join(", "),
      subject: asunto,
      text: texto,
    });
    return true;
  } catch (err) {
    console.error(`[avisos] no pude enviar el correo «${asunto}":`, err instanceof Error ? err.message : err);
    return false;
  }
}
