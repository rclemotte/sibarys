"use client";

import { useFormState, useFormStatus } from "react-dom";
import { unirClientes, type Estado } from "../actions";
import Mensaje from "../Mensaje";

function Boton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn-primary" disabled={pending}>
      {pending ? "Uniendo…" : "Unir"}
    </button>
  );
}

/** Unir este cliente con otro (cuando es el mismo escrito distinto). */
export default function UnirCliente({ id, nombre, otros }: { id: string; nombre: string; otros: { id: string; nombre: string }[] }) {
  const [estado, accion] = useFormState<Estado, FormData>(unirClientes, {});
  return (
    <form action={accion} className="space-y-2">
      <input type="hidden" name="id" value={id} />
      <p className="text-sm font-semibold text-suave">
        Si <b>{nombre}</b> es el mismo cliente que otro, elegilo: sus viajes, plantas, pasajeros y tarifas pasan a ese cliente y{" "}
        {nombre} se borra.
      </p>
      <div className="flex flex-wrap gap-2">
        <select name="destino" className="field max-w-sm" defaultValue="" required>
          <option value="" disabled>
            Elegí el cliente…
          </option>
          {otros.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nombre}
            </option>
          ))}
        </select>
        <Boton />
      </div>
      <Mensaje estado={estado} />
    </form>
  );
}
