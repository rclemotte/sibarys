"use client";

import { useState } from "react";
import { useFormState, useFormStatus } from "react-dom";
import { Copy } from "lucide-react";
import { sumarDias } from "@/lib/viajes";
import { copiarDia, type Estado } from "./actions";

function Boton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn-primary" disabled={pending}>
      {pending ? "Copiando…" : "Copiar"}
    </button>
  );
}

/** Copiar todos los viajes de este día a otro (para servicios que se repiten). */
export default function CopiarDia({ fecha }: { fecha: string }) {
  const [abierto, setAbierto] = useState(false);
  const [estado, accion] = useFormState<Estado, FormData>(copiarDia, {});
  if (!abierto)
    return (
      <button type="button" className="btn-ghost" onClick={() => setAbierto(true)}>
        <Copy size={19} strokeWidth={2.4} /> Copiar día
      </button>
    );
  return (
    <form action={accion} className="card flex w-full flex-wrap items-end gap-3 p-4">
      <input type="hidden" name="desde" value={fecha} />
      <label className="block">
        <span className="label">Copiar los traslados de este día al</span>
        <input type="date" name="hasta" className="field" defaultValue={sumarDias(fecha, 1)} min="2020-01-01" max="2035-12-31" required />
      </label>
      <Boton />
      <button type="button" className="btn-ghost" onClick={() => setAbierto(false)}>
        Cancelar
      </button>
      <p className="w-full text-xs font-semibold text-suave">
        Se copian con la misma hora, empresa, conductor, móvil y pasajeros (sin los cancelados). Después podés editar cada uno.
      </p>
      {estado.error ? <p className="w-full text-sm font-bold text-error">{estado.error}</p> : null}
    </form>
  );
}
