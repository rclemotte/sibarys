"use client";

import { useRef } from "react";
import { cambiarRol } from "./actions";

const ROLES = [
  { valor: "chofer", texto: "Conductor" },
  { valor: "admin", texto: "Coordinador" },
  { valor: "superadmin", texto: "Súper admin" },
];

/** El súper admin cambia el rol de otro usuario (incluido darle súper admin). */
export default function RolSelect({ id, rol, nombre }: { id: string; rol: string; nombre: string }) {
  const form = useRef<HTMLFormElement>(null);
  const sel = useRef<HTMLSelectElement>(null);
  return (
    <form ref={form} action={cambiarRol} key={rol}>
      <input type="hidden" name="id" value={id} />
      <select
        ref={sel}
        name="rol"
        defaultValue={rol}
        aria-label={`Rol de ${nombre}`}
        onChange={(e) => {
          const v = e.target.value;
          const ok =
            v !== "superadmin" ||
            window.confirm(
              `¿Darle permisos de súper admin a ${nombre}? Va a poder hacer todo, incluso cambiar roles y permisos de otros.`
            );
          if (ok) form.current?.requestSubmit();
          else if (sel.current) sel.current.value = rol;
        }}
        className="min-h-[34px] cursor-pointer rounded-lg border border-linea bg-white px-2 text-xs font-bold text-suave"
      >
        {ROLES.map((r) => (
          <option key={r.valor} value={r.valor}>
            {r.texto}
          </option>
        ))}
      </select>
    </form>
  );
}
