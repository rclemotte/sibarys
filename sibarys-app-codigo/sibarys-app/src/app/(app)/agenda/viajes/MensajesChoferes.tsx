"use client";

import { useState } from "react";
import { Check, Copy, MessageCircle } from "lucide-react";
import { fechaMensaje, horaCorta, lineaViaje, saludo, type Viaje } from "@/lib/viajes";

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
    const usuario = vs.some((v) => v.chofer_id);
    return `${saludo(nombre, usuario)}, tus traslados:\n\n*${fechaMensaje(fecha)}*\n\n${vs.map(lineaViaje).join("\n\n")}\n\nPor favor confirmá que los recibiste.`;
  }

  async function copiar(nombre: string, vs: Viaje[]) {
    await navigator.clipboard.writeText(texto(nombre, vs));
    setCopiado(nombre);
    setTimeout(() => setCopiado(null), 2000);
  }

  if (!abierto)
    return (
      <button type="button" className="btn-ghost" onClick={() => setAbierto(true)} disabled={!lista.length}>
        <MessageCircle size={19} strokeWidth={2.4} /> Traslados del día por conductor
      </button>
    );

  return (
    <div className="card w-full space-y-3 p-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="font-display text-lg font-extrabold">Todos los traslados del día, por conductor</p>
          <p className="text-sm font-semibold text-suave">
            &quot;Copiar mensaje&quot; copia el texto con <b>todos</b> los traslados del día de ese conductor; después se pega en su WhatsApp.
            Para pasar un traslado a la vez, usá el botón <b>Enviar al conductor</b> de cada traslado en la lista.
          </p>
        </div>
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
                {vs.length} {vs.length === 1 ? "traslado" : "traslados"} · {vs.map((v) => horaCorta(v.hora)).join(", ")}
              </span>
            </span>
            <button type="button" className="btn-chico shrink-0 bg-brand-suave text-brand-dark" onClick={() => copiar(nombre, vs)}>
              {copiado === nombre ? <Check size={16} /> : <Copy size={16} />} {copiado === nombre ? "¡Copiado! Pegalo en WhatsApp" : "Copiar mensaje"}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
