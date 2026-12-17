"use client";

import { useRef } from "react";
import { LISTA_ESTADOS, ESTADOS, type EstadoViaje } from "@/lib/viajes";
import { TONOS } from "@/components/ui/Etiqueta";
import { cambiarEstado } from "./actions";

/** Cambiar el estado del viaje sin entrar a editarlo. */
export default function EstadoRapido({ id, estado, puedeAnular = true }: { id: string; estado: EstadoViaje; puedeAnular?: boolean }) {
  // Sin permiso: no puede cancelar, y un cancelado queda fijo.
  const bloqueado = !puedeAnular && estado === "cancelado";
  const opciones = puedeAnular || bloqueado ? LISTA_ESTADOS : LISTA_ESTADOS.filter((e) => e.valor !== "cancelado");
  const form = useRef<HTMLFormElement>(null);
  return (
    <form ref={form} action={cambiarEstado} key={estado}>
      <input type="hidden" name="id" value={id} />
      <select
        name="estado"
        defaultValue={estado}
        disabled={bloqueado}
        title={bloqueado ? "Solo el súper admin puede reactivar un traslado cancelado" : undefined}
        onChange={() => form.current?.requestSubmit()}
        aria-label="Estado del traslado"
        className={`min-h-[36px] w-full cursor-pointer rounded-xl border-0 px-2.5 py-1 text-xs font-extrabold lg:w-auto ${bloqueado ? "cursor-default " : ""}${
          estado === "pendiente" ? "titila bg-error text-white" : estado === "cancelado" ? "bg-neutro-suave text-suave" : TONOS[ESTADOS[estado].tono]
        }`}
      >
        {opciones.map((e) => (
          <option key={e.valor} value={e.valor}>
            {e.nombre}
          </option>
        ))}
      </select>
    </form>
  );
}
