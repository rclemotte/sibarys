"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { CheckCircle2, FileSpreadsheet, Upload } from "lucide-react";
import { claveImport, fechaLarga, hoyPy, leerPlanilla, normalizar, type FilaPlanilla } from "@/lib/viajes";
import { importarViajes, terminarImportacion, vincularEmpresas, type FilaImportarViaje } from "../actions";

type Leido = { viajes: FilaImportarViaje[]; dias: number; hoja: string; archivo: string };
const LOTE = 500;

/** Lee la hoja de la agenda (xlsx o csv descargado de Google Sheets). */
async function leerArchivo(archivo: File): Promise<Leido> {
  const XLSX = await import("xlsx");
  const wb = XLSX.read(await archivo.arrayBuffer(), { type: "array" });
  // La hoja de la agenda: la que se llama AGENDA o, si no, la que tenga más viajes
  let mejor: { hoja: string; r: ReturnType<typeof leerPlanilla> } | null = null;
  for (const nombre of wb.SheetNames) {
    const filas = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[nombre], { header: 1, defval: "", raw: true });
    const r = leerPlanilla(filas);
    if (normalizar(nombre) === "AGENDA" && r.viajes.length) {
      mejor = { hoja: nombre, r };
      break;
    }
    if (!mejor || r.viajes.length > mejor.r.viajes.length) mejor = { hoja: nombre, r };
  }
  if (!mejor || !mejor.r.viajes.length) throw new Error("No encontré viajes en el archivo. ¿Es la planilla de la agenda?");
  // Filas idénticas en el mismo archivo: se numeran para no perder ninguna
  const vistas = new Map<string, number>();
  const viajes = mejor.r.viajes.map((v: FilaPlanilla) => {
    const base = claveImport(v);
    const n = (vistas.get(base) ?? 0) + 1;
    vistas.set(base, n);
    return { ...v, clave: n > 1 ? `${base}#${n}` : base };
  });
  return { viajes, dias: mejor.r.dias, hoja: mejor.hoja, archivo: archivo.name };
}

export default function ImportarViajes({
  clientes,
  alias,
}: {
  clientes: { id: string; nombre: string }[];
  alias: { texto: string; cliente_id: string }[];
}) {
  const [leido, setLeido] = useState<Leido | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [desde, setDesde] = useState(hoyPy());
  const [hasta, setHasta] = useState("");
  const [vinculos, setVinculos] = useState<Record<string, string>>({});
  const [progreso, setProgreso] = useState<{ hechos: number; total: number; nuevos: number; repetidos: number } | null>(null);
  const [listo, setListo] = useState(false);

  const conocidos = useMemo(() => {
    const m = new Map<string, string>();
    for (const c of clientes) m.set(normalizar(c.nombre), c.id);
    for (const a of alias) m.set(normalizar(a.texto), a.cliente_id);
    return m;
  }, [clientes, alias]);

  const elegidos = useMemo(
    () => (leido?.viajes ?? []).filter((v) => (!desde || v.fecha >= desde) && (!hasta || v.fecha <= hasta)),
    [leido, desde, hasta]
  );

  // Empresas del rango y a qué cliente corresponden
  const empresas = useMemo(() => {
    const m = new Map<string, number>();
    for (const v of elegidos) if (v.empresa) m.set(v.empresa, (m.get(v.empresa) ?? 0) + 1);
    return Array.from(m.entries())
      .map(([texto, n]) => ({ texto, n, auto: conocidos.get(normalizar(texto)) ?? "" }))
      .sort((a, b) => b.n - a.n);
  }, [elegidos, conocidos]);

  const rango = useMemo(() => {
    const fs = (leido?.viajes ?? []).map((v) => v.fecha).sort();
    return fs.length ? { min: fs[0], max: fs[fs.length - 1] } : null;
  }, [leido]);

  async function elegir(archivo: File) {
    setError(null);
    setLeido(null);
    setProgreso(null);
    setListo(false);
    try {
      setLeido(await leerArchivo(archivo));
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo leer el archivo.");
    }
  }

  async function importar() {
    if (!elegidos.length) return;
    setError(null);
    setListo(false);
    // 1) Guardar los vínculos empresa -> cliente que se eligieron
    const pares = Object.entries(vinculos)
      .filter(([, id]) => id)
      .map(([texto, cliente_id]) => ({ texto, cliente_id }));
    if (pares.length) {
      const r = await vincularEmpresas(pares);
      if (r.error) return setError(r.error);
    }
    // 2) Subir los viajes por lotes
    let nuevos = 0;
    let repetidos = 0;
    setProgreso({ hechos: 0, total: elegidos.length, nuevos, repetidos });
    for (let i = 0; i < elegidos.length; i += LOTE) {
      const r = await importarViajes(elegidos.slice(i, i + LOTE));
      if (r.error) {
        setError(r.error);
        return;
      }
      nuevos += r.nuevos ?? 0;
      repetidos += r.repetidos ?? 0;
      setProgreso({ hechos: Math.min(i + LOTE, elegidos.length), total: elegidos.length, nuevos, repetidos });
    }
    await terminarImportacion();
    setListo(true);
  }

  const importando = progreso !== null && !listo && !error;

  return (
    <div className="space-y-4">
      <section className="card space-y-3">
        <div className="flex items-start gap-3">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-brand-suave text-brand">
            <FileSpreadsheet size={22} />
          </span>
          <div className="text-sm font-semibold text-suave">
            <p className="font-extrabold text-tinta">Cómo descargar la planilla</p>
            En Google Sheets: <b>Archivo → Descargar → Microsoft Excel (.xlsx)</b>. Subí ese archivo acá: se lee la hoja
            AGENDA, día por día. Podés importar las veces que quieras; los viajes que ya estaban no se duplican.
          </div>
        </div>
        <label className="btn-primary w-full cursor-pointer sm:w-auto">
          <Upload size={20} /> Elegir archivo
          <input
            type="file"
            accept=".xlsx,.xls,.csv"
            className="sr-only"
            onChange={(e) => e.target.files?.[0] && elegir(e.target.files[0])}
          />
        </label>
        {error ? <p className="rounded-xl bg-error-suave px-3 py-2 text-sm font-semibold text-error">{error}</p> : null}
      </section>

      {leido ? (
        <>
          <section className="card space-y-3">
            <p className="text-sm font-semibold text-suave">
              <b className="text-tinta">{leido.archivo}</b> · hoja {leido.hoja} · {leido.viajes.length.toLocaleString("es-PY")} viajes en{" "}
              {leido.dias} días
              {rango ? (
                <>
                  {" "}
                  (del {fechaLarga(rango.min)} al {fechaLarga(rango.max)})
                </>
              ) : null}
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="label">Importar desde el día</span>
                <input type="date" className="field" value={desde} onChange={(e) => setDesde(e.target.value)} />
              </label>
              <label className="block">
                <span className="label">Hasta el día (vacío = hasta el final)</span>
                <input type="date" className="field" value={hasta} onChange={(e) => setHasta(e.target.value)} />
              </label>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn-chico bg-neutro-suave text-suave" onClick={() => { setDesde(hoyPy()); setHasta(""); }}>
                De hoy en adelante
              </button>
              <button type="button" className="btn-chico bg-neutro-suave text-suave" onClick={() => { setDesde(""); setHasta(""); }}>
                Todo el archivo (incluye el historial)
              </button>
            </div>
            <p className="font-display text-lg font-extrabold">
              {elegidos.length.toLocaleString("es-PY")} viajes para importar
            </p>
          </section>

          {empresas.length ? (
            <section className="card space-y-3">
              <div>
                <p className="font-display text-lg font-extrabold">Empresas</p>
                <p className="text-sm font-semibold text-suave">
                  Opcional: indicá a qué cliente corresponde cada forma de escribir la empresa (por ejemplo &quot;AE ARG&quot; y
                  &quot;AER ARG&quot;). Se recuerda para las próximas veces. Si no existe el cliente, crealo antes en{" "}
                  <Link href="/agenda/clientes" className="font-extrabold text-brand underline">Clientes</Link>.
                </p>
              </div>
              <ul className="grid gap-2 lg:grid-cols-2">
                {empresas.map((e) => (
                  <li key={e.texto} className="flex items-center gap-2 rounded-2xl border border-linea px-3 py-2">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-extrabold">{e.texto}</span>
                      <span className="text-xs font-semibold text-suave">{e.n} viajes</span>
                    </span>
                    <select
                      className="min-h-[40px] max-w-[55%] rounded-xl border border-linea bg-white px-2 text-sm font-bold"
                      value={vinculos[e.texto] ?? e.auto}
                      onChange={(ev) => setVinculos((v) => ({ ...v, [e.texto]: ev.target.value }))}
                    >
                      <option value="">Sin vincular</option>
                      {clientes.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.nombre}
                        </option>
                      ))}
                    </select>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          <section className="card space-y-3">
            <p className="text-sm font-semibold text-suave">
              Conductor y móvil se vinculan solos cuando coinciden con los choferes y vehículos cargados en la app. Lo que no
              coincida queda escrito igual que en la planilla. Los viajes de días pasados quedan como Finalizados y los que dicen
              &quot;cancelado&quot;, como Cancelados.
            </p>
            <button type="button" className="btn-primary w-full sm:w-auto" disabled={!elegidos.length || importando} onClick={importar}>
              {importando ? "Importando…" : `Importar ${elegidos.length.toLocaleString("es-PY")} viajes`}
            </button>
            {progreso ? (
              <div className="space-y-1">
                <div className="h-3 overflow-hidden rounded-full bg-neutro-suave">
                  <div className="h-full bg-marca transition-all" style={{ width: `${(progreso.hechos / progreso.total) * 100}%` }} />
                </div>
                <p className="text-sm font-semibold text-suave">
                  {progreso.hechos.toLocaleString("es-PY")} de {progreso.total.toLocaleString("es-PY")} · {progreso.nuevos.toLocaleString("es-PY")} nuevos
                  {progreso.repetidos ? ` · ${progreso.repetidos.toLocaleString("es-PY")} ya estaban` : ""}
                </p>
              </div>
            ) : null}
            {listo ? (
              <p className="flex items-center gap-2 rounded-xl bg-ok-suave px-3 py-2 text-sm font-bold text-ok">
                <CheckCircle2 size={18} /> Listo. <Link href="/agenda/viajes" className="underline">Ver los viajes de hoy</Link>
              </p>
            ) : null}
          </section>
        </>
      ) : null}
    </div>
  );
}
