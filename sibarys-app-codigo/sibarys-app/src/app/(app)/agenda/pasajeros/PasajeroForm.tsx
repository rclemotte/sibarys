"use client";

import { useEffect, useRef } from "react";
import { useFormState, useFormStatus } from "react-dom";
import { TIPOS_CLIENTE, type PasajeroAgenda, type SedeAgenda, type TipoCliente } from "@/lib/agenda";
import type { OpcionParada } from "@/lib/tramos";
import { guardarPasajero, type Estado } from "../actions";
import Mensaje from "../Mensaje";

function Guardar({ nuevo }: { nuevo: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn-primary w-full sm:w-auto" disabled={pending}>
      {pending ? "Guardando…" : nuevo ? "Agregar pasajero" : "Guardar cambios"}
    </button>
  );
}

/** Ficha del pasajero: los campos dependen del tipo de cliente. */
export default function PasajeroForm({
  clienteId,
  tipo,
  sedes,
  pasajero,
  paradas = [],
}: {
  clienteId: string;
  tipo: TipoCliente;
  sedes: SedeAgenda[];
  pasajero?: PasajeroAgenda;
  paradas?: OpcionParada[];
}) {
  const tramos = Array.from(new Set(paradas.map((p) => p.tramo)));
  const t = TIPOS_CLIENTE[tipo];
  const [estado, accion] = useFormState<Estado, FormData>(guardarPasajero, {});
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (estado.success && !pasajero) ref.current?.reset();
  }, [estado, pasajero]);

  return (
    <form ref={ref} action={accion} className="card space-y-3">
      <input type="hidden" name="cliente_id" value={clienteId} />
      {pasajero ? <input type="hidden" name="id" value={pasajero.id} /> : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block sm:col-span-2">
          <span className="label">Nombre y apellido</span>
          <input name="nombre" className="field" defaultValue={pasajero?.nombre ?? ""} required />
        </label>
        <label className="block">
          <span className="label">Cédula</span>
          <input name="cedula" className="field" inputMode="numeric" defaultValue={pasajero?.cedula ?? ""} placeholder="Sin puntos" />
        </label>
        <label className="block">
          <span className="label">Teléfono</span>
          <input name="telefono" type="tel" className="field" defaultValue={pasajero?.telefono ?? ""} placeholder="0981 000 000" />
        </label>
        {t.pideSede ? (
          <label className="block">
            <span className="label">{t.sede}</span>
            <select name="sede_id" className="field" defaultValue={pasajero?.sede_id ?? ""}>
              <option value="">Sin {t.sede.toLowerCase()}</option>
              {sedes
                .filter((s) => s.activo || s.id === pasajero?.sede_id)
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nombre}
                  </option>
                ))}
            </select>
          </label>
        ) : null}
        {t.pideTurno ? (
          <label className="block">
            <span className="label">Turno</span>
            <input name="turno" className="field" defaultValue={pasajero?.turno ?? ""} placeholder="Ej. Mañana, 06:00 a 14:00" />
          </label>
        ) : null}
        {t.pideDireccion ? (
          <>
            <label className="block">
              <span className="label">Dirección de su casa</span>
              <input name="direccion" className="field" defaultValue={pasajero?.direccion ?? ""} />
            </label>
            <label className="block">
              <span className="label">Ubicación (link de Google Maps)</span>
              <input name="ubicacion" className="field" defaultValue={pasajero?.ubicacion ?? ""} placeholder="https://maps.app.goo.gl/…" />
            </label>
          </>
        ) : null}
        <label className="block sm:col-span-2">
          <span className="label">Notas</span>
          <input name="notas" className="field" defaultValue={pasajero?.notas ?? ""} />
        </label>
      </div>
      {tipo === "industrial" ? (
        paradas.length ? (
          <label className="block sm:max-w-md">
            <span className="label">Parada del tramo</span>
            <select name="parada_id" className="field" defaultValue={pasajero?.parada_id ?? ""}>
              <option value="">Sin parada</option>
              {tramos.map((t) => (
                <optgroup key={t} label={t}>
                  {paradas
                    .filter((p) => p.tramo === t)
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nombre}
                      </option>
                    ))}
                </optgroup>
              ))}
            </select>
          </label>
        ) : (
          <p className="text-xs font-semibold text-suave">La parada se elige cuando el cliente tenga tramos cargados (Agenda → Tramos y horarios).</p>
        )
      ) : null}
      <Mensaje estado={estado} />
      <Guardar nuevo={!pasajero} />
    </form>
  );
}
