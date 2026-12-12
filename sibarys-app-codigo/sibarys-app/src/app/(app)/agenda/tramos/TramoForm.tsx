"use client";

import { useState } from "react";
import { useFormState, useFormStatus } from "react-dom";
import type { Tramo } from "@/lib/tramos";
import { guardarTramo, type Estado } from "./actions";
import Mensaje from "../Mensaje";

function Guardar({ nuevo }: { nuevo: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn-primary w-full sm:w-auto" disabled={pending}>
      {pending ? "Guardando…" : nuevo ? "Crear tramo" : "Guardar cambios"}
    </button>
  );
}

/** Alta o edición de un tramo: cliente, nombre y planta. El precio va en el Tarifario. */
export default function TramoForm({
  tramo,
  clientes,
  sedes,
  clienteInicial = "",
}: {
  clienteInicial?: string;
  tramo?: Tramo;
  clientes: { id: string; nombre: string; tipo?: string }[];
  sedes: { id: string; cliente_id: string; nombre: string }[];
}) {
  const [estado, accion] = useFormState<Estado, FormData>(guardarTramo, {});
  const [cliente, setCliente] = useState(tramo?.cliente_id ?? clienteInicial);
  const plantas = sedes.filter((s) => s.cliente_id === cliente);

  return (
    <form action={accion} className="card space-y-3">
      {tramo ? <input type="hidden" name="id" value={tramo.id} /> : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="label">Cliente</span>
          <select name="cliente_id" className="field" value={cliente} onChange={(e) => setCliente(e.target.value)} required>
            <option value="" disabled>
              Elegí el cliente…
            </option>
            {clientes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nombre}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="label">Nombre del tramo</span>
          <input name="nombre" className="field" defaultValue={tramo?.nombre ?? ""} placeholder="Ej. Tramo 1" required />
        </label>
        <label className="block">
          <span className="label">Planta</span>
          <select name="sede_id" className="field" defaultValue={tramo?.sede_id ?? ""} key={cliente}>
            <option value="">{plantas.length ? "Sin elegir" : "El cliente no tiene plantas cargadas"}</option>
            {plantas.map((s) => (
              <option key={s.id} value={s.id}>
                {s.nombre}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="block">
        <span className="label">Descripción</span>
        <input name="descripcion" className="field" defaultValue={tramo?.descripcion ?? ""} placeholder="Ej. Zona San Lorenzo – Fernando de la Mora" />
      </label>
      <p className="text-xs font-semibold text-suave">
        El precio del tramo se carga en el Tarifario del cliente (origen: el nombre del tramo).
      </p>
      <Mensaje estado={estado} />
      <Guardar nuevo={!tramo} />
    </form>
  );
}
