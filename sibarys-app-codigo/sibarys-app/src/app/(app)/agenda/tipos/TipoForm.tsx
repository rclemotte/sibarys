"use client";

import { useFormState, useFormStatus } from "react-dom";
import { COMO_FUNCIONA, LISTA_TIPOS, type TipoExtra } from "@/lib/agenda";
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
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="label">Nombre del tipo</span>
          <input name="nombre" className="field" defaultValue={tipo?.nombre ?? ""} placeholder="Ej. Agencias de viaje" required />
        </label>
        <label className="block">
          <span className="label">Cómo funciona</span>
          <select name="base" className="field" defaultValue={tipo?.base ?? "variable"} required>
            {LISTA_TIPOS.map((t) => (
              <option key={t.valor} value={t.valor}>
                {COMO_FUNCIONA[t.valor]}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="block">
        <span className="label">Descripción (opcional)</span>
        <input name="descripcion" className="field" defaultValue={tipo?.descripcion ?? ""} placeholder="Para qué clientes es" />
      </label>
      <Boton nuevo={!tipo} />
      <Mensaje estado={estado} />
    </form>
  );
}
