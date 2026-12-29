"use client";

import { useState } from "react";
import { useFormState, useFormStatus } from "react-dom";
import Link from "next/link";
import type { ClienteAgenda, OpcionTipo } from "@/lib/agenda";
import { guardarCliente, type Estado } from "../actions";
import Mensaje from "../Mensaje";

function Guardar({ nuevo }: { nuevo: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn-primary w-full sm:w-auto" disabled={pending}>
      {pending ? "Guardando…" : nuevo ? "Crear cliente" : "Guardar cambios"}
    </button>
  );
}

/** Alta o edición de un cliente. */
export default function ClienteForm({ cliente, tipos }: { cliente?: ClienteAgenda; tipos: OpcionTipo[] }) {
  const [estado, accion] = useFormState<Estado, FormData>(guardarCliente, {});
  const [tipo, setTipo] = useState<string>(cliente ? (cliente.categoria_id ? `c:${cliente.categoria_id}` : cliente.tipo) : "");
  const info = tipos.find((t) => t.valor === tipo);

  return (
    <form action={accion} className="card space-y-4">
      {cliente ? <input type="hidden" name="id" value={cliente.id} /> : null}
      <input type="hidden" name="tipo" value={tipo} />
      {cliente?.categoria_id ? <input type="hidden" name="tenia_categoria" value="1" /> : null}

      <div>
        <div className="flex items-baseline justify-between gap-2">
          <p className="label">Tipo de cliente</p>
          <Link href="/agenda/clientes/tipos" className="text-xs font-bold text-brand-dark underline">
            Crear o editar tipos
          </Link>
        </div>
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
          {tipos.map((t) => (
            <button
              key={t.valor}
              type="button"
              onClick={() => setTipo(t.valor)}
              aria-pressed={tipo === t.valor}
              className={`rounded-2xl border px-3 py-3 text-left text-sm font-extrabold transition ${
                tipo === t.valor
                  ? "border-brand bg-brand-suave text-tinta"
                  : "border-linea bg-white text-suave hover:border-brand/50"
              }`}
            >
              {t.nombre}
            </button>
          ))}
        </div>
        {info ? <p className="mt-2 text-xs font-semibold text-suave">{info.descripcion}</p> : null}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="label">Nombre</span>
          <input name="nombre" className="field" defaultValue={cliente?.nombre ?? ""} placeholder="Ej. Frigorífico Norte" required />
        </label>
        <label className="block">
          <span className="label">Razón social</span>
          <input name="razon_social" className="field" defaultValue={cliente?.razon_social ?? ""} />
        </label>
        <label className="block">
          <span className="label">RUC</span>
          <input name="ruc" className="field" defaultValue={cliente?.ruc ?? ""} placeholder="80000000-0" />
        </label>
        <label className="block">
          <span className="label">Persona de contacto</span>
          <input name="contacto" className="field" defaultValue={cliente?.contacto ?? ""} placeholder="Ej. RRHH, Ana López" />
        </label>
        <label className="block">
          <span className="label">Teléfono</span>
          <input name="telefono" type="tel" className="field" defaultValue={cliente?.telefono ?? ""} />
        </label>
        <label className="block">
          <span className="label">Correo</span>
          <input name="email" type="email" className="field" defaultValue={cliente?.email ?? ""} />
        </label>
      </div>
      <label className="block">
        <span className="label">Notas</span>
        <textarea name="notas" rows={2} className="field" defaultValue={cliente?.notas ?? ""} />
      </label>

      <Mensaje estado={estado} />
      <Guardar nuevo={!cliente} />
    </form>
  );
}
