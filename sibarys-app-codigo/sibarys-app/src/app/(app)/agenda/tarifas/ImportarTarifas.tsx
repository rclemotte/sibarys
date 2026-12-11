"use client";

import { useState } from "react";
import { FileUp } from "lucide-react";
import { CATEGORIAS, formatoPrecio, leerTarifario, type FilaTarifa, type Moneda } from "@/lib/tarifas";
import { normalizar } from "@/lib/viajes";
import { importarTarifas } from "./actions";

/** Importar un tarifario desde Excel (formato del tarifario del Sheraton). */
export default function ImportarTarifas({ clienteId, clienteNombre }: { clienteId: string | null; clienteNombre: string }) {
  const [abierto, setAbierto] = useState(false);
  const [moneda, setMoneda] = useState<Moneda>("USD");
  const [hojas, setHojas] = useState<{ nombre: string; filas: unknown[][] }[]>([]);
  const [hoja, setHoja] = useState("");
  const [msg, setMsg] = useState<{ error?: string; success?: string }>({});
  const [enviando, setEnviando] = useState(false);

  const actual = hojas.find((h) => h.nombre === hoja);
  const leido = actual ? leerTarifario(actual.filas, moneda) : null;

  async function elegir(archivo: File) {
    setMsg({});
    const XLSX = await import("xlsx");
    const wb = XLSX.read(await archivo.arrayBuffer(), { type: "array" });
    const hs = wb.SheetNames.map((nombre) => ({
      nombre,
      filas: XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[nombre], { header: 1, defval: "", raw: true }),
    }));
    setHojas(hs);
    const tar = hs.find((h) => normalizar(h.nombre).includes("TARIFA")) ?? hs.find((h) => leerTarifario(h.filas, moneda).filas.length) ?? hs[0];
    setHoja(tar?.nombre ?? "");
  }

  async function importar(filas: FilaTarifa[]) {
    setEnviando(true);
    setMsg(await importarTarifas(clienteId, moneda, filas));
    setEnviando(false);
  }

  if (!abierto)
    return (
      <button type="button" className="btn-ghost" onClick={() => setAbierto(true)}>
        <FileUp size={19} /> Importar desde Excel
      </button>
    );

  return (
    <div className="card w-full space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="font-display text-lg font-extrabold">Importar tarifario para {clienteNombre}</p>
        <button type="button" className="btn-chico bg-neutro-suave text-suave" onClick={() => setAbierto(false)}>
          Cerrar
        </button>
      </div>
      <p className="text-sm font-semibold text-suave">
        Columnas: <b>Origen</b>, <b>Destino</b> y una columna de precio por tipo de vehículo (Auto, Van, Minibús, Bus), como el
        tarifario del Sheraton. Si un recorrido ya existe, se reemplaza.
      </p>
      <div className="flex flex-wrap items-end gap-3">
        <label className="block">
          <span className="label">Moneda de los precios</span>
          <select className="field" value={moneda} onChange={(e) => setMoneda(e.target.value as Moneda)}>
            <option value="USD">Dólares (US$)</option>
            <option value="PYG">Guaraníes (₲)</option>
          </select>
        </label>
        <label className="btn-primary cursor-pointer">
          Elegir archivo
          <input type="file" accept=".xlsx,.xls,.csv" className="sr-only" onChange={(e) => e.target.files?.[0] && elegir(e.target.files[0])} />
        </label>
        {hojas.length > 1 ? (
          <label className="block">
            <span className="label">Hoja</span>
            <select className="field" value={hoja} onChange={(e) => setHoja(e.target.value)}>
              {hojas.map((h) => (
                <option key={h.nombre}>{h.nombre}</option>
              ))}
            </select>
          </label>
        ) : null}
      </div>
      {leido?.error ? <p className="text-sm font-bold text-error">{leido.error}</p> : null}
      {leido && leido.filas.length ? (
        <>
          <p className="font-extrabold">{leido.filas.length} recorridos encontrados. Primeros:</p>
          <ul className="space-y-1 text-sm">
            {leido.filas.slice(0, 6).map((f, i) => (
              <li key={i}>
                <b>{f.origen ? `${f.origen} → ` : ""}{f.destino}</b>:{" "}
                {CATEGORIAS.filter((c) => f.precios[c.valor] !== undefined)
                  .map((c) => `${c.nombre} ${formatoPrecio(f.precios[c.valor], moneda)}`)
                  .join(" · ")}
              </li>
            ))}
          </ul>
          <button type="button" className="btn-primary" disabled={enviando} onClick={() => importar(leido.filas)}>
            {enviando ? "Importando…" : `Importar ${leido.filas.length} recorridos`}
          </button>
        </>
      ) : null}
      {msg.error ? <p className="rounded-xl bg-error-suave px-3 py-2 text-sm font-semibold text-error">{msg.error}</p> : null}
      {msg.success ? <p className="rounded-xl bg-ok-suave px-3 py-2 text-sm font-semibold text-ok">{msg.success}</p> : null}
    </div>
  );
}
