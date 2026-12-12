"use client";

import { useEffect, useRef } from "react";
import { useFormState, useFormStatus } from "react-dom";
import type { Lugar } from "@/lib/viajes";
import { guardarLugar, type Estado } from "./actions";
import Mensaje from "../Mensaje";

function Guardar({ nuevo }: { nuevo: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn-primary" disabled={pending}>
      {pending ? "Guardando…" : nuevo ? "Agregar lugar" : "Guardar"}
    </button>
  );
}

export default function LugarForm({ lugar, nombre }: { lugar?: Lugar; nombre?: string }) {
  const [estado, accion] = useFormState<Estado, FormData>(guardarLugar, {});
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (estado.success && !lugar) ref.current?.reset();
  }, [estado, lugar]);
  return (
    <form ref={ref} action={accion} className="space-y-3">
      {lugar ? <input type="hidden" name="id" value={lugar.id} /> : null}
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="block">
          <span className="label">Nombre</span>
          <input name="nombre" className="field uppercase" defaultValue={lugar?.nombre ?? nombre ?? ""} placeholder="Ej. AEROPUERTO" required />
        </label>
        <label className="block">
          <span className="label">Dirección</span>
          <input name="direccion" className="field" defaultValue={lugar?.direccion ?? ""} />
        </label>
        <label className="block">
          <span className="label">Ubicación (link de Google Maps)</span>
          <input name="ubicacion" className="field" defaultValue={lugar?.ubicacion ?? ""} placeholder="https://maps.app.goo.gl/…" />
        </label>
      </div>
      <Mensaje estado={estado} />
      <Guardar nuevo={!lugar} />
    </form>
  );
}
