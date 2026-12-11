"use client";

import { useState } from "react";
import { Check, Copy, MessageCircle } from "lucide-react";
import { fechaLarga, horaCorta, type Viaje } from "@/lib/viajes";

/** Texto de los viajes del día de cada conductor, listo para pegar en WhatsApp. */
export default function MensajesChoferes({ fecha, viajes }: { fecha: string; viajes: Viaje[] }) {
  const [abierto, setAbierto] = useState(false);
  const [copiado, setCopiado] = useState<string | null>(null);

  const porConductor = new Map<string, Viaje[]>();
  for (const v of viajes) {
    if (!v.conductor) continue;
    const k = v.conductor.trim().toUpperCase();
    porConductor.set(k, [...(porConductor.get(k) ?? []), v]);
  }
  const lista = Array.from(porConductor.entries()).sort(([a], [b]) => a.localeCompare(b));

  function texto(nombre: string, vs: Viaje[]) {
    const lineas = vs.map((v) => {
      const partes = [
        `*${horaCorta(v.hora)}* ${v.empresa ?? ""}`.trim(),
        v.pasajeros ? `Pax: ${v.pasajeros}` : null,
        `${v.desde ?? "—"} → ${v.hasta ?? "—"}`,
        v.movil ? `Móvil: ${v.movil}` : null,
        v.espera ? `Espera: ${v.espera}` : null,
        v.notas ? v.notas : null,
      ].filter(Boolean);
      return partes.join("\n");
    });
    const pila = nombre.split(" ")[0].toLowerCase();
    return `Hola ${pila.charAt(0).toUpperCase() + pila.slice(1)}, tus viajes del ${fechaLarga(fecha).toLowerCase()}:\n\n${lineas.join("\n\n")}`;
  }

  async function copiar(nombre: string, vs: Viaje[]) {
    await navigator.clipboard.writeText(texto(nombre, vs));
    setCopiado(nombre);
    setTimeout(() => setCopiado(null), 2000);
  }

  if (!abierto)
    return (
      <button type="button" className="btn-ghost" onClick={() => setAbierto(true)} disabled={!lista.length}>
        <MessageCircle size={19} strokeWidth={2.4} /> Mensajes a choferes
      </button>
    );

  return (
    <div className="card w-full space-y-3 p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="font-display text-lg font-extrabold">Viajes de cada conductor</p>
        <button type="button" className="btn-chico bg-neutro-suave text-suave" onClick={() => setAbierto(false)}>
          Cerrar
        </button>
      </div>
      <ul className="grid gap-2 lg:grid-cols-2">
        {lista.map(([nombre, vs]) => (
          <li key={nombre} className="flex items-center justify-between gap-2 rounded-2xl border border-linea px-3 py-2">
            <span className="min-w-0">
              <span className="block truncate font-extrabold">{nombre}</span>
              <span className="text-xs font-semibold text-suave">
                {vs.length} {vs.length === 1 ? "viaje" : "viajes"} · {vs.map((v) => horaCorta(v.hora)).join(", ")}
              </span>
            </span>
            <button type="button" className="btn-chico shrink-0 bg-brand-suave text-brand-dark" onClick={() => copiar(nombre, vs)}>
              {copiado === nombre ? <Check size={16} /> : <Copy size={16} />} {copiado === nombre ? "Copiado" : "Copiar"}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
