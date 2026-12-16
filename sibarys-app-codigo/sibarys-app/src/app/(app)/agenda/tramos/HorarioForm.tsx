"use client";

import { useEffect, useRef, useState } from "react";
import { useFormState, useFormStatus } from "react-dom";
import { DIAS, SENTIDOS, type Horario, type Sentido } from "@/lib/tramos";
import { guardarHorario, type Estado } from "./actions";
import Mensaje from "../Mensaje";

function Guardar({ nuevo }: { nuevo: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn-primary" disabled={pending}>
      {pending ? "Guardando…" : nuevo ? "Agregar horario" : "Guardar"}
    </button>
  );
}

/** Horario de un tramo: sentido, hora, días, conductor y móvil (con rotación opcional). */
export default function HorarioForm({
  tramoId,
  horario,
  conductores,
  moviles,
}: {
  tramoId: string;
  horario?: Horario;
  conductores: string[];
  moviles: string[];
}) {
  const [estado, accion] = useFormState<Estado, FormData>(guardarHorario, {});
  const [sentido, setSentido] = useState<Sentido>(horario?.sentido ?? "entrada");
  const [rotacion, setRotacion] = useState(Boolean(horario?.conductor_alt));
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (estado.success && !horario) {
      ref.current?.reset();
      setRotacion(false);
    }
  }, [estado, horario]);
  const dias = horario?.dias ?? [1, 2, 3, 4, 5, 6];
  const lc = `lc-${horario?.id ?? "n"}`;
  const lm = `lm-${horario?.id ?? "n"}`;

  return (
    <form ref={ref} action={accion} className="space-y-3">
      <input type="hidden" name="tramo_id" value={tramoId} />
      {horario ? <input type="hidden" name="id" value={horario.id} /> : null}
      <input type="hidden" name="sentido" value={sentido} />
      <datalist id={lc}>
        {conductores.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>
      <datalist id={lm}>
        {moviles.map((m) => (
          <option key={m} value={m} />
        ))}
      </datalist>

      <div className="grid gap-3 sm:grid-cols-[auto_1fr]">
        <div>
          <span className="label">Sentido</span>
          <div className="flex gap-2">
            {(Object.keys(SENTIDOS) as Sentido[]).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setSentido(s)}
                aria-pressed={sentido === s}
                title={SENTIDOS[s].ayuda}
                className={`rounded-2xl border px-4 py-2.5 text-sm font-extrabold ${
                  sentido === s ? "border-brand bg-brand-suave text-tinta" : "border-linea bg-white text-suave"
                }`}
              >
                {SENTIDOS[s].nombre}
              </button>
            ))}
          </div>
        </div>
        <label className="block sm:max-w-[180px]">
          <span className="label">Hora de salida</span>
          <input type="time" name="hora" className="field" defaultValue={horario?.hora?.slice(0, 5) ?? ""} required />
        </label>
      </div>

      <div>
        <span className="label">Días</span>
        <div className="flex flex-wrap gap-2">
          {DIAS.map((d) => (
            <label key={d.n} className="cursor-pointer">
              <input type="checkbox" name="dias" value={d.n} defaultChecked={dias.includes(d.n)} className="peer sr-only" />
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl border border-linea bg-white font-extrabold text-suave peer-checked:border-brand peer-checked:bg-marca peer-checked:text-tinta" title={d.nombre}>
                {d.corto}
              </span>
            </label>
          ))}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="label">Conductor</span>
          <input name="conductor" list={lc} className="field" defaultValue={horario?.conductor ?? ""} placeholder="Vacío = sin asignar" autoComplete="off" />
        </label>
        <label className="block">
          <span className="label">Móvil</span>
          <input name="movil" list={lm} className="field" defaultValue={horario?.movil ?? ""} placeholder="Ej. STARIA 619" autoComplete="off" />
        </label>
      </div>

      <label className="flex items-center gap-2 text-sm font-extrabold">
        <input type="checkbox" checked={rotacion} onChange={(e) => setRotacion(e.target.checked)} className="h-5 w-5 accent-brand" />
        Rota día por medio con otro conductor
      </label>
      {rotacion ? (
        <div className="grid gap-3 rounded-2xl bg-fondo p-3 sm:grid-cols-3">
          <label className="block">
            <span className="label">Otro conductor</span>
            <input name="conductor_alt" list={lc} className="field" defaultValue={horario?.conductor_alt ?? ""} required autoComplete="off" />
          </label>
          <label className="block">
            <span className="label">Su móvil (si cambia)</span>
            <input name="movil_alt" list={lm} className="field" defaultValue={horario?.movil_alt ?? ""} autoComplete="off" />
          </label>
          <label className="block">
            <span className="label">Un día que le toca al primero</span>
            <input type="date" name="rotacion_desde" className="field" defaultValue={horario?.rotacion_desde ?? ""} required />
          </label>
        </div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="label">Pasajeros</span>
          <input name="pasajeros" className="field" defaultValue={horario?.pasajeros ?? "FUNCIONARIOS"} />
        </label>
        <label className="block">
          <span className="label">Notas</span>
          <input name="notas" className="field" defaultValue={horario?.notas ?? ""} />
        </label>
      </div>
      <Mensaje estado={estado} />
      <Guardar nuevo={!horario} />
    </form>
  );
}
