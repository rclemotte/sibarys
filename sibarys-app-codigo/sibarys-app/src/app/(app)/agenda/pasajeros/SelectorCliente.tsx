"use client";

import { useRouter } from "next/navigation";

/** Elegir el cliente cuyos pasajeros se ven. */
export default function SelectorCliente({
  clientes,
  actual,
}: {
  clientes: { id: string; nombre: string }[];
  actual: string;
}) {
  const router = useRouter();
  return (
    <label className="block">
      <span className="sr-only">Cliente</span>
      <select
        className="field bg-white text-tinta"
        value={actual}
        onChange={(e) => router.push(`/agenda/pasajeros${e.target.value ? `?cliente=${e.target.value}` : ""}`)}
      >
        <option value="">Elegí un cliente…</option>
        {clientes.map((c) => (
          <option key={c.id} value={c.id}>
            {c.nombre}
          </option>
        ))}
      </select>
    </label>
  );
}
