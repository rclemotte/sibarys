"use client";

import { useFormState, useFormStatus } from "react-dom";
import { CalendarPlus } from "lucide-react";
import { sumarDias } from "@/lib/viajes";
import { generarViajes, type Estado } from "./actions";
import Mensaje from "../Mensaje";

function Boton({ texto, clase = "btn-primary", ayuda }: { texto: string; clase?: string; ayuda?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={clase} disabled={pending} title={ayuda}>
      <CalendarPlus size={19} /> {pending ? "Generando…" : texto}
    </button>
  );
}

/**
 * Crea los viajes de los tramos entre dos fechas (los que ya existen no se repiten).
 * Con `fecha` fija, genera solo ese día (para el botón de la pantalla de viajes).
 */
export default function GenerarViajes({ hoy, tramoId, fecha }: { hoy: string; tramoId?: string; fecha?: string }) {
  const [estado, accion] = useFormState<Estado, FormData>(generarViajes, {});
  if (fecha)
    return (
      <form action={accion} className="contents">
        <input type="hidden" name="desde" value={fecha} />
        <input type="hidden" name="hasta" value={fecha} />
        <Boton
          texto="Traslados de tramos"
          clase="btn-ghost"
          ayuda="Crea solos los traslados de este día a partir de los horarios fijos de los tramos (recorridos de planta)"
        />
        {estado.error || estado.success ? (
          <div className="w-full">
            <Mensaje estado={estado} />
          </div>
        ) : null}
      </form>
    );
  return (
    <form action={accion} className="card space-y-3">
      {tramoId ? <input type="hidden" name="tramo_id" value={tramoId} /> : null}
      <div>
        <p className="font-display text-lg font-extrabold">Generar traslados</p>
        <p className="text-sm font-semibold text-suave">
          Crea en la agenda los traslados de {tramoId ? "este tramo" : "todos los tramos"} según sus horarios y días, con su
          conductor y móvil. Los que ya estaban no se repiten.
        </p>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <label className="block">
          <span className="label">Desde</span>
          <input type="date" name="desde" className="field" defaultValue={hoy} required />
        </label>
        <label className="block">
          <span className="label">Hasta</span>
          <input type="date" name="hasta" className="field" defaultValue={sumarDias(hoy, 6)} required />
        </label>
        <Boton texto="Generar" />
      </div>
      <Mensaje estado={estado} />
    </form>
  );
}
