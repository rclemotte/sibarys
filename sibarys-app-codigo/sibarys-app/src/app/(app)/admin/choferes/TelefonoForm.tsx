"use client";

import { useFormState, useFormStatus } from "react-dom";
import { guardarTelefono, type TelefonoState } from "./actions";

function Boton() {
  const { pending } = useFormStatus();
  return (
    <button
      disabled={pending}
      className="rounded-lg border border-linea px-2.5 py-1.5 text-xs font-bold text-suave hover:bg-fondo disabled:opacity-40"
    >
      {pending ? "Guardando…" : "Guardar"}
    </button>
  );
}

/** Teléfono de WhatsApp del chofer, con aviso de guardado o de error. */
export default function TelefonoForm({
  id,
  telefono,
}: {
  id: string;
  telefono: string;
}) {
  const [state, action] = useFormState<TelefonoState, FormData>(
    guardarTelefono,
    {}
  );
  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="id" value={id} />
      <label className="text-xs font-bold text-suave" htmlFor={`tel-${id}`}>
        WhatsApp
      </label>
      <input
        id={`tel-${id}`}
        name="telefono"
        inputMode="tel"
        autoComplete="off"
        defaultValue={telefono}
        placeholder="0981 123 456"
        className="min-h-[36px] w-40 rounded-lg border border-linea bg-white px-2 text-sm"
      />
      <Boton />
      {state.ok ? (
        <span key={state.n} className="text-xs font-bold text-ok">
          ✓ {state.ok}
        </span>
      ) : null}
      {state.error ? (
        <span key={state.n} className="text-xs font-bold text-error">
          {state.error}
        </span>
      ) : null}
    </form>
  );
}
