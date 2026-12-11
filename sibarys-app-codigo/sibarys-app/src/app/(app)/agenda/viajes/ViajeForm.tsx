"use client";

import { useMemo, useState } from "react";
import { useFormState, useFormStatus } from "react-dom";
import { LISTA_ESTADOS, normalizar, type Viaje } from "@/lib/viajes";
import { guardarViaje, type Estado } from "./actions";

export type Sugerencias = {
  empresas: string[];
  conductores: string[];
  moviles: string[];
  lugares: string[];
  /** Pasajeros cargados por empresa (nombre del cliente en mayúsculas -> nombres) */
  pasajeros: Record<string, string[]>;
};

function Botones({ nuevo }: { nuevo: boolean }) {
  const { pending } = useFormStatus();
  return (
    <div className="flex flex-wrap gap-2">
      <button type="submit" className="btn-primary" disabled={pending}>
        {pending ? "Guardando…" : nuevo ? "Guardar viaje" : "Guardar cambios"}
      </button>
      {nuevo ? (
        <button type="submit" name="seguir" value="1" className="btn-ghost" disabled={pending}>
          Guardar y cargar otro
        </button>
      ) : null}
    </div>
  );
}

function Lista({ id, valores }: { id: string; valores: string[] }) {
  return (
    <datalist id={id}>
      {valores.map((v) => (
        <option key={v} value={v} />
      ))}
    </datalist>
  );
}

/** Alta o edición de un viaje, con las mismas columnas que la planilla. */
export default function ViajeForm({
  viaje,
  fecha,
  empresaInicial,
  sugerencias,
}: {
  viaje?: Viaje;
  fecha: string;
  empresaInicial?: string;
  sugerencias: Sugerencias;
}) {
  const [estado, accion] = useFormState<Estado, FormData>(guardarViaje, {});
  const [empresa, setEmpresa] = useState(viaje?.empresa ?? empresaInicial ?? "");
  const [pasajeros, setPasajeros] = useState(viaje?.pasajeros ?? "");
  const [buscar, setBuscar] = useState("");
  const delCliente = useMemo(() => sugerencias.pasajeros[normalizar(empresa)] ?? [], [empresa, sugerencias.pasajeros]);
  const filtrados = delCliente.filter((p) => !buscar || normalizar(p).includes(normalizar(buscar))).slice(0, 40);

  function agregar(nombre: string) {
    setPasajeros((p) => (p.trim() ? `${p.trim()} / ${nombre}` : nombre));
  }

  return (
    <form action={accion} className="card space-y-4">
      {viaje ? <input type="hidden" name="id" value={viaje.id} /> : null}
      <Lista id="l-empresas" valores={sugerencias.empresas} />
      <Lista id="l-conductores" valores={sugerencias.conductores} />
      <Lista id="l-moviles" valores={sugerencias.moviles} />
      <Lista id="l-lugares" valores={sugerencias.lugares} />

      <div className="grid gap-3 sm:grid-cols-3">
        <label className="block">
          <span className="label">Fecha</span>
          <input type="date" name="fecha" className="field" defaultValue={viaje?.fecha ?? fecha} required />
        </label>
        <label className="block">
          <span className="label">Hora</span>
          <input type="time" name="hora" className="field" defaultValue={viaje?.hora?.slice(0, 5) ?? ""} />
        </label>
        <label className="block">
          <span className="label">Empresa</span>
          <input
            name="empresa"
            list="l-empresas"
            className="field"
            value={empresa}
            onChange={(e) => setEmpresa(e.target.value)}
            placeholder="Ej. LATAM"
            autoComplete="off"
          />
        </label>
      </div>

      <div>
        <label className="block">
          <span className="label">Pasajero/s</span>
          <textarea
            name="pasajeros"
            rows={2}
            className="field"
            value={pasajeros}
            onChange={(e) => setPasajeros(e.target.value)}
            placeholder="Ej. 06:45 CLAUDIA / 06:50 MARIA FERNANDA"
          />
        </label>
        {delCliente.length ? (
          <div className="mt-2 rounded-2xl bg-fondo p-3">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <span className="text-xs font-extrabold text-suave">Pasajeros de {empresa}:</span>
              {delCliente.length > 12 ? (
                <input
                  value={buscar}
                  onChange={(e) => setBuscar(e.target.value)}
                  placeholder="Buscar…"
                  className="min-h-[32px] rounded-xl border border-linea bg-white px-2 text-sm"
                />
              ) : null}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {filtrados.map((p) => (
                <button key={p} type="button" onClick={() => agregar(p)} className="btn-chico bg-white text-tinta hover:bg-brand-suave">
                  + {p}
                </button>
              ))}
            </div>
          </div>
        ) : null}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="label">Desde</span>
          <input name="desde" list="l-lugares" className="field" defaultValue={viaje?.desde ?? ""} placeholder="Ej. DOMICILIO" autoComplete="off" />
        </label>
        <label className="block">
          <span className="label">Hasta</span>
          <input name="hasta" list="l-lugares" className="field" defaultValue={viaje?.hasta ?? ""} placeholder="Ej. AEROPUERTO" autoComplete="off" />
        </label>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="label">Conductor</span>
          <input
            name="conductor"
            list="l-conductores"
            className="field"
            defaultValue={viaje?.conductor ?? ""}
            placeholder="Vacío = sin asignar"
            autoComplete="off"
          />
        </label>
        <label className="block">
          <span className="label">Móvil</span>
          <input name="movil" list="l-moviles" className="field" defaultValue={viaje?.movil ?? ""} placeholder="Ej. CRETA 958" autoComplete="off" />
        </label>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <label className="block">
          <span className="label">Espera</span>
          <input name="espera" className="field" defaultValue={viaje?.espera ?? ""} placeholder="Ej. 1 hora" />
        </label>
        <label className="block sm:col-span-2">
          <span className="label">Otros datos</span>
          <input name="notas" className="field" defaultValue={viaje?.notas ?? ""} placeholder="Vuelo, contacto, indicaciones…" />
        </label>
      </div>

      <label className="block sm:max-w-xs">
        <span className="label">Estado</span>
        <select name="estado" className="field" defaultValue={viaje?.estado ?? "pendiente"}>
          {LISTA_ESTADOS.map((e) => (
            <option key={e.valor} value={e.valor}>
              {e.nombre}
            </option>
          ))}
        </select>
        <span className="mt-1 block text-xs font-semibold text-suave">
          Al cargar conductor o móvil pasa solo a &quot;Asignado&quot;.
        </span>
      </label>

      {estado.error ? (
        <p className="rounded-xl bg-error-suave px-3 py-2 text-sm font-semibold text-error">{estado.error}</p>
      ) : null}
      <Botones nuevo={!viaje} />
    </form>
  );
}
