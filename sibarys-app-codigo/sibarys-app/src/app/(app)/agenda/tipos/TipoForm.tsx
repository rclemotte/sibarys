"use client";

import { useFormState, useFormStatus } from "react-dom";
import type { TipoExtra } from "@/lib/agenda";
import { guardarTipoCliente, type Estado } from "../actions";
import Mensaje from "../Mensaje";

function Boton({ nuevo }: { nuevo: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn-primary" disabled={pending}>
      {pending ? "Guardando…" : nuevo ? "Crear tipo" : "Guardar"}
    </button>
  );
}

/** Crear o editar un tipo de cliente. */
export default function TipoForm({ tipo }: { tipo?: TipoExtra }) {
  const [estado, accion] = useFormState<Estado, FormData>(guardarTipoCliente, {});
  return (
    <form action={accion} className="space-y-3" key={tipo ? undefined : estado.success ?? ""}>
      {tipo ? <input type="hidden" name="id" value={tipo.id} /> : null}
      {/* Solo el nombre: cómo funciona y la descripción se mantienen (los nuevos funcionan como ocasionales). */}
      <input type="hidden" name="base" value={tipo?.base ?? "variable"} />
      <input type="hidden" name="descripcion" value={tipo?.descripcion ?? ""} />
      <div className="flex flex-wrap items-end gap-2">
        <label className="block min-w-[240px] flex-1">
          <span className="label">Nombre del tipo</span>
          <input name="nombre" className="field" defaultValue={tipo?.nombre ?? ""} placeholder="Ej. Agencia de viajes" required />
        </label>
        <Boton nuevo={!tipo} />
      </div>
      <Mensaje estado={estado} />
    </form>
  );
}
