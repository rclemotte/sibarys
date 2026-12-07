"use client";

import { useEffect, useRef } from "react";
import { useFormState, useFormStatus } from "react-dom";
import type { SedeAgenda } from "@/lib/agenda";
import { guardarSede, type Estado } from "../actions";
import Mensaje from "../Mensaje";

function Guardar({ texto }: { texto: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn-primary" disabled={pending}>
      {pending ? "Guardando…" : texto}
    </button>
  );
}

/** Alta o edición de una planta, sede u hotel del cliente. */
export default function SedeForm({
  clienteId,
  nombreSede,
  sede,
}: {
  clienteId: string;
  nombreSede: string;
  sede?: SedeAgenda;
}) {
  const [estado, accion] = useFormState<Estado, FormData>(guardarSede, {});
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (estado.success && !sede) ref.current?.reset();
  }, [estado, sede]);

  return (
    <form ref={ref} action={accion} className="space-y-3">
      <input type="hidden" name="cliente_id" value={clienteId} />
      {sede ? <input type="hidden" name="id" value={sede.id} /> : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="label">Nombre de la {nombreSede.toLowerCase()}</span>
          <input name="nombre" className="field" defaultValue={sede?.nombre ?? ""} required />
        </label>
        <label className="block">
          <span className="label">Ciudad</span>
          <input name="ciudad" className="field" defaultValue={sede?.ciudad ?? ""} placeholder="Ej. Luque" />
        </label>
        <label className="block">
          <span className="label">Dirección</span>
          <input name="direccion" className="field" defaultValue={sede?.direccion ?? ""} />
        </label>
        <label className="block">
          <span className="label">Ubicación (link de Google Maps)</span>
          <input name="ubicacion" className="field" defaultValue={sede?.ubicacion ?? ""} placeholder="https://maps.app.goo.gl/…" />
        </label>
      </div>
      <Mensaje estado={estado} />
      <Guardar texto={sede ? "Guardar" : `Agregar ${nombreSede.toLowerCase()}`} />
    </form>
  );
}
