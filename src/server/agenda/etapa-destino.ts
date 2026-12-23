/**
 * A qué etapa del Pipeline pasa el lead por lo que ocurre con su visita.
 *
 * Si el negocio tiene la etapa con ese nombre («Visita agendada», «Visita
 * realizada»), va directo a ella. Sin ella, al agendar avanza un paso y al
 * marcar la visita como realizada no se mueve.
 */

export type EtapaVisita = {
  id: string;
  name: string;
  position: number;
  kind: "open" | "won" | "lost";
};

export type HitoVisita = "agendada" | "realizada";

const NOMBRES: Record<HitoVisita, string> = {
  agendada: "visita agendada",
  realizada: "visita realizada",
};

/** El id de la etapa de destino, o `null` si el lead se queda donde está. */
export function destinoPorVisita(
  stages: readonly EtapaVisita[],
  actualId: string,
  hito: HitoVisita
): string | null {
  const orden = [...stages].sort((a, b) => a.position - b.position);
  const actual = orden.findIndex((s) => s.id === actualId);
  if (actual < 0) return null;
  // Ganado y perdido son finales: una visita no los reabre.
  if (orden[actual]!.kind !== "open") return null;

  const propia = orden.findIndex(
    (s) => s.kind === "open" && s.name.trim().toLowerCase() === NOMBRES[hito]
  );
  if (propia >= 0) return propia > actual ? orden[propia]!.id : null;

  if (hito === "realizada") return null;
  return orden.find((s, i) => i > actual && s.kind === "open")?.id ?? null;
}
