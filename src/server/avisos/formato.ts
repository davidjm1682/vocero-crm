/** Fechas y textos de los avisos. Puro, para probarlo suelto. */

export function fechaHoraLocal(d: Date, timezone: string): string {
  return new Intl.DateTimeFormat("es-CL", {
    timeZone: timezone,
    weekday: "long",
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);
}

export function soloHoraLocal(d: Date, timezone: string): string {
  return new Intl.DateTimeFormat("es-CL", {
    timeZone: timezone,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);
}

/** AAAA-MM-DD del día local: la clave del resumen diario. */
export function diaLocal(d: Date, timezone: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

export function horaDelDia(d: Date, timezone: string): number {
  return Number(
    new Intl.DateTimeFormat("en-GB", { timeZone: timezone, hour: "2-digit", hour12: false }).format(d)
  ) % 24;
}

export function textoRecordatorio(
  nombre: string,
  cuando: Date,
  timezone: string,
  propiedad?: string | null
): string {
  const primer = nombre.trim().split(/\s+/)[0] || "";
  const saludo = primer ? `Hola ${primer} 👋` : "Hola 👋";
  return `${saludo} Te recordamos tu visita ${propiedad ? `a ${propiedad}, ` : "de "}${fechaHoraLocal(cuando, timezone)}. Si necesitas cambiarla o cancelarla, responde este mensaje.`;
}
