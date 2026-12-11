"use client";

import { useEffect, useState } from "react";
import { useFormState, useFormStatus } from "react-dom";
import { Plus } from "lucide-react";
import { CATEGORIAS, type Ruta } from "@/lib/tarifas";
import { guardarRuta, type Estado } from "./actions";

function Guardar() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn-primary" disabled={pending}>
      {pending ? "Guardando…" : "Guardar"}
    </button>
  );
}

/** Agregar o editar un recorrido del tarifario (precio por categoría). */
export default function RutaForm({ clienteId, ruta }: { clienteId: string | null; ruta?: Ruta }) {
  const [abierto, setAbierto] = useState(false);
  const [estado, accion] = useFormState<Estado, FormData>(guardarRuta, {});
  useEffect(() => {
    if (estado.success) setAbierto(false);
  }, [estado]);

  if (!abierto)
    return ruta ? (
      <button type="button" className="btn-chico bg-brand-suave text-brand-dark" onClick={() => setAbierto(true)}>
        Editar
      </button>
    ) : (
      <button type="button" className="btn-primary" onClick={() => setAbierto(true)}>
        <Plus size={20} strokeWidth={2.6} /> Agregar recorrido
      </button>
    );

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4" onClick={() => setAbierto(false)}>
      <form
        action={accion}
        onClick={(e) => e.stopPropagation()}
        className="max-h-[92vh] w-full max-w-xl space-y-3 overflow-y-auto rounded-t-[28px] bg-white p-5 text-left sm:rounded-[28px]"
      >
        <p className="font-display text-xl font-extrabold">{ruta ? "Editar recorrido" : "Nuevo recorrido"}</p>
        {clienteId ? <input type="hidden" name="cliente_id" value={clienteId} /> : null}
        {ruta ? (
          <>
            <input type="hidden" name="antes_origen" value={ruta.origen ?? ""} />
            <input type="hidden" name="antes_destino" value={ruta.destino} />
            <input type="hidden" name="antes_moneda" value={ruta.moneda} />
          </>
        ) : null}
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="label">Origen</span>
            <input name="origen" className="field" defaultValue={ruta?.origen ?? ""} placeholder="Ej. Hotel" />
          </label>
          <label className="block">
            <span className="label">Destino o servicio</span>
            <input name="destino" className="field" defaultValue={ruta?.destino ?? ""} placeholder="Ej. Aeropuerto" required />
          </label>
        </div>
        <label className="block sm:max-w-[200px]">
          <span className="label">Moneda</span>
          <select name="moneda" className="field" defaultValue={ruta?.moneda ?? "USD"}>
            <option value="USD">Dólares (US$)</option>
            <option value="PYG">Guaraníes (₲)</option>
          </select>
        </label>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {CATEGORIAS.map((c) => (
            <label key={c.valor} className="block">
              <span className="label">
                {c.nombre} <span className="text-xs font-bold text-tenue">{c.pax}</span>
              </span>
              <input
                name={`precio_${c.valor}`}
                inputMode="decimal"
                className="field"
                defaultValue={ruta?.precios[c.valor] ?? ""}
                placeholder="—"
              />
            </label>
          ))}
        </div>
        <label className="block">
          <span className="label">Notas</span>
          <input name="notas" className="field" defaultValue={ruta?.notas ?? ""} placeholder="Ej. mínimo 3 horas" />
        </label>
        {estado.error ? <p className="rounded-xl bg-error-suave px-3 py-2 text-sm font-semibold text-error">{estado.error}</p> : null}
        <div className="flex gap-2">
          <Guardar />
          <button type="button" className="btn-ghost" onClick={() => setAbierto(false)}>
            Cancelar
          </button>
        </div>
      </form>
    </div>
  );
}
