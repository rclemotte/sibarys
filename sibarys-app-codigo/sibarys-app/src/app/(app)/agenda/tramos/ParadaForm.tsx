"use client";

import { useEffect, useRef } from "react";
import { useFormState, useFormStatus } from "react-dom";
import type { Parada } from "@/lib/tramos";
import { guardarParada, type Estado } from "./actions";
import Mensaje from "../Mensaje";

function Guardar({ nueva }: { nueva: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn-primary" disabled={pending}>
      {pending ? "Guardando…" : nueva ? "Agregar parada" : "Guardar"}
    </button>
  );
}

export default function ParadaForm({ tramoId, parada }: { tramoId: string; parada?: Parada }) {
  const [estado, accion] = useFormState<Estado, FormData>(guardarParada, {});
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (estado.success && !parada) ref.current?.reset();
  }, [estado, parada]);
  return (
    <form ref={ref} action={accion} className="space-y-3">
      <input type="hidden" name="tramo_id" value={tramoId} />
      {parada ? <input type="hidden" name="id" value={parada.id} /> : null}
      <div className="grid gap-3 sm:grid-cols-[2fr_1fr]">
        <label className="block">
          <span className="label">Parada</span>
          <input name="nombre" className="field" defaultValue={parada?.nombre ?? ""} placeholder="Ej. Terminal de San Lorenzo" required />
        </label>
        <label className="block">
          <span className="label">Minutos después de salir</span>
          <input name="minutos" type="number" min={0} className="field" defaultValue={parada?.minutos ?? ""} placeholder="Ej. 15" />
        </label>
        <label className="block">
          <span className="label">Dirección o referencia</span>
          <input name="direccion" className="field" defaultValue={parada?.direccion ?? ""} placeholder="Ej. Frente al Super 6" />
        </label>
        <label className="block">
          <span className="label">Ubicación (link de Maps)</span>
          <input name="ubicacion" className="field" defaultValue={parada?.ubicacion ?? ""} placeholder="https://maps.app.goo.gl/…" />
        </label>
      </div>
      <Mensaje estado={estado} />
      <Guardar nueva={!parada} />
    </form>
  );
}
