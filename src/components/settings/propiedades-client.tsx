"use client";

import { useCallback, useEffect, useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { CampoFoto } from "@/components/settings/campo-foto";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  MONEDAS,
  OPERACIONES,
  TIPOS,
  type PropiedadDto,
} from "@/lib/propiedades";

const SELECT =
  "flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus-visible:border-brand focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-brand-soft";

type Form = {
  nombre: string;
  operacion: string;
  tipo: string;
  comuna: string;
  direccion: string;
  precio: string;
  moneda: string;
  gastosComunes: string;
  dormitorios: string;
  banos: string;
  metros: string;
  descripcion: string;
  fotoPortada: string;
  fotoLiving: string;
  fotoDormitorio: string;
  fotoCocina: string;
  disponible: boolean;
};

const VACIO: Form = {
  nombre: "",
  operacion: "arriendo",
  tipo: "Departamento",
  comuna: "",
  direccion: "",
  precio: "",
  moneda: "CLP",
  gastosComunes: "",
  dormitorios: "",
  banos: "",
  metros: "",
  descripcion: "",
  fotoPortada: "",
  fotoLiving: "",
  fotoDormitorio: "",
  fotoCocina: "",
  disponible: true,
};

const s = (v: string | number | null) => (v === null ? "" : String(v));
const n = (v: string) => (v.trim() === "" ? null : Number(v.replace(/\D/g, "")));

function desdeDto(p: PropiedadDto): Form {
  return {
    nombre: p.nombre,
    operacion: p.operacion,
    tipo: p.tipo,
    comuna: p.comuna,
    direccion: s(p.direccion),
    precio: s(p.precio),
    moneda: p.moneda,
    gastosComunes: s(p.gastosComunes),
    dormitorios: s(p.dormitorios),
    banos: s(p.banos),
    metros: s(p.metros),
    descripcion: s(p.descripcion),
    fotoPortada: s(p.fotoPortada),
    fotoLiving: s(p.fotoLiving),
    fotoDormitorio: s(p.fotoDormitorio),
    fotoCocina: s(p.fotoCocina),
    disponible: p.disponible,
  };
}

function precioTexto(p: PropiedadDto): string {
  const num = p.precio.toLocaleString("es-CL");
  return p.moneda === "UF" ? `${num} UF` : `$${num}`;
}

/**
 * Ajustes → Propiedades. El catálogo que el asistente consulta para ofrecer
 * propiedades reales: precio, gastos comunes, fotos. Lo que no está aquí, el
 * agente no lo inventa.
 */
export function PropiedadesClient() {
  const [lista, setLista] = useState<PropiedadDto[] | null>(null);
  const [puedeEditar, setPuedeEditar] = useState(false);
  // `null` = cerrado; `""` = creando; un id = editando esa.
  const [editando, setEditando] = useState<string | null>(null);
  const [f, setF] = useState<Form>(VACIO);
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  const cargar = useCallback(async () => {
    const res = await fetch("/api/propiedades").catch(() => null);
    if (!res?.ok) return;
    const d = (await res.json()) as { propiedades: PropiedadDto[]; puedeEditar: boolean };
    setLista(d.propiedades);
    setPuedeEditar(d.puedeEditar);
  }, []);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  const set = (k: keyof Form) => (e: { target: { value: string } }) =>
    setF((prev) => ({ ...prev, [k]: e.target.value }));

  function abrir(p: PropiedadDto | null) {
    setEditando(p?.id ?? "");
    setF(p ? desdeDto(p) : VACIO);
    setError(null);
  }

  async function guardar() {
    setGuardando(true);
    setError(null);
    const nueva = editando === "";
    const cuerpo = {
      nombre: f.nombre,
      operacion: f.operacion,
      tipo: f.tipo,
      comuna: f.comuna,
      direccion: f.direccion || null,
      precio: n(f.precio) ?? 0,
      moneda: f.moneda,
      gastosComunes: n(f.gastosComunes),
      dormitorios: n(f.dormitorios),
      banos: n(f.banos),
      metros: n(f.metros),
      descripcion: f.descripcion || null,
      fotoPortada: f.fotoPortada || null,
      fotoLiving: f.fotoLiving || null,
      fotoDormitorio: f.fotoDormitorio || null,
      fotoCocina: f.fotoCocina || null,
      disponible: f.disponible,
    };
    const res = await fetch(nueva ? "/api/propiedades" : `/api/propiedades/${editando}`, {
      method: nueva ? "POST" : "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(cuerpo),
    }).catch(() => null);
    setGuardando(false);
    if (!res?.ok) {
      const d = (await res?.json().catch(() => null)) as { error?: { message?: string } } | null;
      setError(d?.error?.message ?? "No se pudo guardar. Revisa los datos y la conexión.");
      return;
    }
    setEditando(null);
    void cargar();
  }

  async function borrar(p: PropiedadDto) {
    if (!window.confirm(`¿Borrar «${p.nombre}»?`)) return;
    const res = await fetch(`/api/propiedades/${p.id}`, { method: "DELETE" }).catch(() => null);
    if (res?.ok) void cargar();
  }

  const arriendo = f.operacion === "arriendo";

  return (
    <div className="max-w-3xl space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Propiedades</CardTitle>
          <CardDescription>
            El catálogo que consulta tu asistente cuando un cliente pregunta por una propiedad:
            precio, gastos comunes, dormitorios y fotos. Lo que no esté aquí, el asistente no lo
            inventa. Desmarca «Disponible» cuando se arriende o se venda, para que deje de ofrecerla.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {lista === null ? (
            <p className="text-sm text-muted-foreground">Cargando…</p>
          ) : lista.length === 0 && editando === null ? (
            <p className="text-sm text-text-2">Aún no hay propiedades.</p>
          ) : (
            <ul className="divide-y rounded-md border">
              {lista.map((p) => (
                <li key={p.id} className="flex items-start gap-3 px-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold">
                      {p.nombre}
                      {!p.disponible && (
                        <span className="ml-2 rounded bg-subtle px-1.5 py-0.5 text-xs font-normal text-text-3">
                          No disponible
                        </span>
                      )}
                    </p>
                    <p className="text-sm text-text-2">
                      {p.tipo} en {p.operacion} · {p.comuna} · {precioTexto(p)}
                      {p.gastosComunes !== null && ` + GC $${p.gastosComunes.toLocaleString("es-CL")}`}
                      {p.dormitorios !== null && ` · ${p.dormitorios} dorm.`}
                    </p>
                  </div>
                  {puedeEditar && (
                    <span className="flex shrink-0 items-center gap-1">
                      <Button variant="ghost" size="icon" aria-label={`Editar ${p.nombre}`} onClick={() => abrir(p)}>
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button variant="ghost" size="icon" aria-label={`Borrar ${p.nombre}`} onClick={() => void borrar(p)}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}

          {puedeEditar && editando === null && (
            <Button variant="outline" size="sm" onClick={() => abrir(null)}>
              <Plus className="h-4 w-4" /> Nueva propiedad
            </Button>
          )}

          {editando !== null && (
            <div className="space-y-3 rounded-md border bg-subtle p-3" data-testid="form-propiedad">
              <div className="space-y-1.5">
                <Label htmlFor="pr-nombre">Nombre</Label>
                <Input id="pr-nombre" value={f.nombre} onChange={set("nombre")} maxLength={160}
                  placeholder="Depto 2D2B luminoso cerca del metro" autoFocus />
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor="pr-op">Operación</Label>
                  <select id="pr-op" className={SELECT} value={f.operacion} onChange={set("operacion")}>
                    {OPERACIONES.map((o) => <option key={o} value={o}>{o === "arriendo" ? "Arriendo" : "Venta"}</option>)}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="pr-tipo">Tipo</Label>
                  <select id="pr-tipo" className={SELECT} value={f.tipo} onChange={set("tipo")}>
                    {TIPOS.map((t) => <option key={t} value={t}>{t}</option>)}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="pr-comuna">Comuna</Label>
                  <Input id="pr-comuna" value={f.comuna} onChange={set("comuna")} maxLength={80} placeholder="Ñuñoa" />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pr-dir">Dirección (la da el asistente solo si la piden)</Label>
                <Input id="pr-dir" value={f.direccion} onChange={set("direccion")} maxLength={2000} />
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor="pr-precio">{arriendo ? "Arriendo mensual" : "Precio"}</Label>
                  <Input id="pr-precio" inputMode="numeric" value={f.precio} onChange={set("precio")} placeholder="550000" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="pr-moneda">Moneda</Label>
                  <select id="pr-moneda" className={SELECT} value={f.moneda} onChange={set("moneda")}>
                    {MONEDAS.map((m) => <option key={m} value={m}>{m === "CLP" ? "Pesos (CLP)" : "UF"}</option>)}
                  </select>
                </div>
                {arriendo && (
                  <div className="space-y-1.5">
                    <Label htmlFor="pr-gc">Gastos comunes ($)</Label>
                    <Input id="pr-gc" inputMode="numeric" value={f.gastosComunes} onChange={set("gastosComunes")} placeholder="60000" />
                  </div>
                )}
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor="pr-dorm">Dormitorios</Label>
                  <Input id="pr-dorm" inputMode="numeric" value={f.dormitorios} onChange={set("dormitorios")} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="pr-banos">Baños</Label>
                  <Input id="pr-banos" inputMode="numeric" value={f.banos} onChange={set("banos")} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="pr-m2">Metros cuadrados</Label>
                  <Input id="pr-m2" inputMode="numeric" value={f.metros} onChange={set("metros")} />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pr-desc">Descripción</Label>
                <Textarea id="pr-desc" rows={3} value={f.descripcion} onChange={set("descripcion")} maxLength={2000}
                  placeholder="Estacionamiento, bodega, orientación, mascotas…" />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {(["fotoPortada", "fotoLiving", "fotoDormitorio", "fotoCocina"] as const).map((k) => (
                  <CampoFoto
                    key={k}
                    id={`pr-${k}`}
                    etiqueta={`Foto ${k === "fotoPortada" ? "principal" : k === "fotoLiving" ? "del living" : k === "fotoDormitorio" ? "del dormitorio" : "de la cocina"}`}
                    valor={f[k]}
                    onChange={(v) => setF((prev) => ({ ...prev, [k]: v }))}
                  />
                ))}
              </div>
              <div className="flex items-center gap-2">
                <Switch checked={f.disponible} onCheckedChange={(v) => setF((p) => ({ ...p, disponible: v }))} label="Disponible" size="sm" />
                <span className="text-sm">Disponible (el asistente puede ofrecerla)</span>
              </div>
              {error && (
                <p role="alert" className="text-xs text-destructive">{error}</p>
              )}
              <div className="flex gap-2">
                <Button size="sm" disabled={guardando || !f.nombre.trim() || !f.comuna.trim() || !f.precio.trim()} onClick={() => void guardar()}>
                  {guardando ? "Guardando…" : "Guardar"}
                </Button>
                <Button size="sm" variant="outline" disabled={guardando} onClick={() => setEditando(null)}>
                  Cancelar
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
