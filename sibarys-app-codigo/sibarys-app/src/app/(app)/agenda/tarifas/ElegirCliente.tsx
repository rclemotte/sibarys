"use client";

import { useRouter } from "next/navigation";

/** Tarifa general o de un cliente. */
export default function ElegirCliente({ clientes, actual }: { clientes: { id: string; nombre: string }[]; actual: string }) {
  const router = useRouter();
  return (
    <select
      className="field max-w-md bg-white text-tinta"
      value={actual}
      onChange={(e) => router.push(`/agenda/tarifas${e.target.value ? `?cliente=${e.target.value}` : ""}`)}
      aria-label="Cliente"
    >
      <option value="">Tarifa general (todos los clientes)</option>
      {clientes.map((c) => (
        <option key={c.id} value={c.id}>
          {c.nombre}
        </option>
      ))}
    </select>
  );
}
