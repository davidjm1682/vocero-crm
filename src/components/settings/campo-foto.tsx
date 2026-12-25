"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { esFotoSubida, urlDeVista } from "@/lib/fotos-propiedad";

const LADO_MAXIMO = 1600;

/**
 * Reduce la foto y la convierte a JPEG antes de subirla: las del celular pesan
 * más de lo que WhatsApp acepta (5 MB).
 */
async function preparar(archivo: File): Promise<Blob> {
  const imagen = await createImageBitmap(archivo, { imageOrientation: "from-image" });
  const escala = Math.min(1, LADO_MAXIMO / Math.max(imagen.width, imagen.height));
  const lienzo = document.createElement("canvas");
  lienzo.width = Math.round(imagen.width * escala);
  lienzo.height = Math.round(imagen.height * escala);
  const ctx = lienzo.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, lienzo.width, lienzo.height);
  ctx.drawImage(imagen, 0, 0, lienzo.width, lienzo.height);
  return new Promise((ok, mal) =>
    lienzo.toBlob((b) => (b ? ok(b) : mal(new Error("sin imagen"))), "image/jpeg", 0.85)
  );
}

export function CampoFoto({
  id,
  etiqueta,
  valor,
  onChange,
}: {
  id: string;
  etiqueta: string;
  valor: string;
  onChange: (v: string) => void;
}) {
  const [subiendo, setSubiendo] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function subir(archivo: File) {
    setSubiendo(true);
    setError(null);
    try {
      const form = new FormData();
      form.append("file", await preparar(archivo), "foto.jpg");
      const res = await fetch("/api/propiedades/foto", { method: "POST", body: form });
      const d = (await res.json().catch(() => null)) as { foto?: string; error?: { message?: string } } | null;
      if (!res.ok || !d?.foto) throw new Error(d?.error?.message ?? "No se pudo subir la foto");
      onChange(d.foto);
    } catch (err) {
      setError(
        err instanceof Error && err.name !== "InvalidStateError"
          ? err.message
          : "Ese archivo no se pudo leer. Usa una foto JPG o PNG."
      );
    } finally {
      setSubiendo(false);
    }
  }

  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{etiqueta}</Label>
      {valor && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={urlDeVista(valor)} alt={etiqueta} className="h-28 w-full rounded-md border object-cover" />
      )}
      <input
        id={id}
        type="file"
        accept="image/*"
        disabled={subiendo}
        onChange={(e) => {
          const archivo = e.target.files?.[0];
          e.target.value = "";
          if (archivo) void subir(archivo);
        }}
        className="block w-full text-sm file:mr-3 file:rounded-md file:border file:bg-background file:px-3 file:py-1.5 file:text-sm"
      />
      {subiendo && <p role="status" className="text-xs text-muted-foreground">Subiendo…</p>}
      {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
      {esFotoSubida(valor) ? (
        <Button type="button" size="sm" variant="outline" onClick={() => onChange("")}>
          Quitar foto
        </Button>
      ) : (
        <Input
          aria-label={`${etiqueta} (enlace)`}
          value={valor}
          onChange={(e) => onChange(e.target.value)}
          maxLength={1000}
          placeholder="o pega un enlace https://…"
        />
      )}
    </div>
  );
}
