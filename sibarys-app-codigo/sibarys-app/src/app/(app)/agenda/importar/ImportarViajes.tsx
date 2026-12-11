"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { CheckCircle2, FileSpreadsheet, Upload } from "lucide-react";
import { LISTA_TIPOS } from "@/lib/agenda";
import { leerTarifario, type FilaTarifa } from "@/lib/tarifas";
import {
  adivinarTipo,
  agruparEmpresas,
  claveImport,
  fechaLarga,
  hoyPy,
  leerPlanilla,
  normalizar,
  type FilaPlanilla,
} from "@/lib/viajes";
import { importarTarifarioDe } from "../tarifas/actions";
import { importarViajes, prepararClientes, terminarImportacion, type FilaImportarViaje, type PlanCliente } from "../viajes/actions";

type Tarifario = { hoja: string; cliente: string; filas: FilaTarifa[] };
type Leido = { viajes: FilaImportarViaje[]; dias: number; hoja: string; archivo: string; tarifarios: Tarifario[] };
const LOTE = 500;

/** Lee la hoja de la agenda (xlsx o csv descargado de Google Sheets). */
async function leerArchivo(archivo: File): Promise<Leido> {
  const XLSX = await import("xlsx");
  const wb = XLSX.read(await archivo.arrayBuffer(), { type: "array" });
  // La hoja de la agenda: la que se llama AGENDA o, si no, la que tenga más viajes
  let mejor: { hoja: string; r: ReturnType<typeof leerPlanilla> } | null = null;
  const tarifarios: Tarifario[] = [];
  for (const nombre of wb.SheetNames) {
    const filas = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[nombre], { header: 1, defval: "", raw: true });
    if (normalizar(nombre).includes("TARIFARIO")) {
      const t = leerTarifario(filas, "USD");
      if (t.filas.length) tarifarios.push({ hoja: nombre, cliente: normalizar(nombre).replace("TARIFARIO", "").trim(), filas: t.filas });
      continue;
    }
    const r = leerPlanilla(filas);
    if (normalizar(nombre) === "AGENDA" && r.viajes.length) {
      mejor = { hoja: nombre, r };
      continue;
    }
    if (mejor && normalizar(mejor.hoja) === "AGENDA") continue;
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
  return { viajes, dias: mejor.r.dias, hoja: mejor.hoja, archivo: archivo.name, tarifarios };
}

type Decision = { accion: "crear" | "vincular" | "nada"; cliente_id: string; nombre: string; tipo: string };

export default function ImportarViajes({
  clientes,
  alias,
}: {
  clientes: { id: string; nombre: string }[];
  alias: { texto: string; cliente_id: string }[];
}) {
  const [leido, setLeido] = useState<Leido | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");
  const [cambios, setCambios] = useState<Record<string, Partial<Decision>>>({});
  const [conTarifarios, setConTarifarios] = useState(true);
  const [paso, setPaso] = useState<string | null>(null);
  const [progreso, setProgreso] = useState<{ hechos: number; total: number; nuevos: number; repetidos: number } | null>(null);
  const [resumen, setResumen] = useState<string[] | null>(null);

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

  // Empresas agrupadas (variantes y errores de tipeo juntos) y qué hacer con cada una
  const grupos = useMemo(() => {
    const m = new Map<string, number>();
    for (const v of elegidos) if (v.empresa) m.set(v.empresa, (m.get(v.empresa) ?? 0) + 1);
    return agruparEmpresas(Array.from(m, ([texto, n]) => ({ texto, n }))).map((g) => {
      const existente =
        conocidos.get(normalizar(g.nombre)) ?? g.variantes.map((v) => conocidos.get(normalizar(v))).find(Boolean) ?? "";
      const base: Decision = existente
        ? { accion: "vincular", cliente_id: existente, nombre: g.nombre, tipo: adivinarTipo(g.nombre) }
        : { accion: "crear", cliente_id: "", nombre: g.nombre, tipo: adivinarTipo(g.nombre) };
      return { ...g, d: { ...base, ...cambios[g.clave] } as Decision };
    });
  }, [elegidos, conocidos, cambios]);

  const aCrear = grupos.filter((g) => g.d.accion === "crear").length;

  const rango = useMemo(() => {
    const fs = (leido?.viajes ?? []).map((v) => v.fecha).sort();
    return fs.length ? { min: fs[0], max: fs[fs.length - 1] } : null;
  }, [leido]);

  function cambiar(clave: string, c: Partial<Decision>) {
    setCambios((x) => ({ ...x, [clave]: { ...x[clave], ...c } }));
  }

  async function elegir(archivo: File) {
    setError(null);
    setLeido(null);
    setProgreso(null);
    setResumen(null);
    setCambios({});
    try {
      setLeido(await leerArchivo(archivo));
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo leer el archivo.");
    }
  }

  async function importar() {
    if (!leido || !elegidos.length) return;
    setError(null);
    setResumen(null);
    const hecho: string[] = [];
    // 1) Clientes: crear los que faltan y recordar cómo se escribe cada empresa
    setPaso("Creando clientes…");
    const plan: PlanCliente[] = grupos.map((g) => ({
      accion: g.d.accion,
      cliente_id: g.d.cliente_id || undefined,
      nombre: g.d.nombre,
      tipo: g.d.tipo,
      variantes: g.variantes,
    }));
    const rc = await prepararClientes(plan);
    if (rc.error) {
      setPaso(null);
      return setError(rc.error);
    }
    if (rc.creados) hecho.push(`${rc.creados} clientes nuevos`);
    // 2) Viajes, por lotes
    setPaso("Importando viajes…");
    let nuevos = 0;
    let repetidos = 0;
    setProgreso({ hechos: 0, total: elegidos.length, nuevos, repetidos });
    for (let i = 0; i < elegidos.length; i += LOTE) {
      const r = await importarViajes(elegidos.slice(i, i + LOTE));
      if (r.error) {
        setPaso(null);
        return setError(r.error);
      }
      nuevos += r.nuevos ?? 0;
      repetidos += r.repetidos ?? 0;
      setProgreso({ hechos: Math.min(i + LOTE, elegidos.length), total: elegidos.length, nuevos, repetidos });
    }
    hecho.push(`${nuevos.toLocaleString("es-PY")} viajes nuevos${repetidos ? ` (${repetidos.toLocaleString("es-PY")} ya estaban)` : ""}`);
    // 3) Tarifarios de la misma planilla
    if (conTarifarios) {
      for (const t of leido.tarifarios) {
        setPaso(`Importando ${t.hoja}…`);
        const r = await importarTarifarioDe(t.cliente, "USD", t.filas);
        if (r.error) {
          setPaso(null);
          return setError(`${t.hoja}: ${r.error}`);
        }
        hecho.push(`${t.hoja}: ${t.filas.length} recorridos`);
      }
    }
    await terminarImportacion();
    setPaso(null);
    setResumen(hecho);
  }

  const importando = paso !== null;

  return (
    <div className="space-y-4">
      <section className="card space-y-3">
        <div className="flex items-start gap-3">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-brand-suave text-brand">
            <FileSpreadsheet size={22} />
          </span>
          <div className="text-sm font-semibold text-suave">
            <p className="font-extrabold text-tinta">Cómo descargar la planilla</p>
            En Google Sheets: <b>Archivo → Descargar → Microsoft Excel (.xlsx)</b>. Se lee la hoja AGENDA día por día, se crean
            los clientes que falten y se cargan las hojas &quot;TARIFARIO&quot;. Podés importar las veces que quieras: lo que ya
            estaba no se duplica.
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
              <b className="text-tinta">{leido.archivo}</b> · {leido.viajes.length.toLocaleString("es-PY")} viajes en {leido.dias}{" "}
              días
              {rango ? ` (del ${fechaLarga(rango.min).toLowerCase()} al ${fechaLarga(rango.max).toLowerCase()})` : ""}
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="label">Desde el día (vacío = desde el principio)</span>
                <input type="date" className="field" value={desde} onChange={(e) => setDesde(e.target.value)} />
              </label>
              <label className="block">
                <span className="label">Hasta el día (vacío = hasta el final)</span>
                <input type="date" className="field" value={hasta} onChange={(e) => setHasta(e.target.value)} />
              </label>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn-chico bg-neutro-suave text-suave" onClick={() => { setDesde(""); setHasta(""); }}>
                Todo el archivo
              </button>
              <button type="button" className="btn-chico bg-neutro-suave text-suave" onClick={() => { setDesde(hoyPy()); setHasta(""); }}>
                De hoy en adelante
              </button>
            </div>
          </section>

          {grupos.length ? (
            <section className="card space-y-3">
              <div>
                <p className="font-display text-lg font-extrabold">
                  Clientes <span className="text-tenue">· {grupos.length}</span>
                </p>
                <p className="text-sm font-semibold text-suave">
                  Las distintas formas de escribir una empresa (&quot;PARGLASS M2&quot;, &quot;SHEARTON&quot;) ya están agrupadas.
                  Se van a crear <b>{aCrear}</b> clientes nuevos con el tipo que se ve. Podés cambiar lo que quieras acá o
                  después, en cada cliente (ahí también se pueden unir dos clientes o eliminarlos).
                </p>
              </div>
              <ul className="divide-y divide-linea">
                {grupos.map((g) => (
                  <li key={g.clave} className="grid gap-2 py-2.5 lg:grid-cols-[1fr_auto_auto] lg:items-center">
                    <div className="min-w-0">
                      {g.d.accion === "crear" ? (
                        <input
                          className="min-h-[40px] w-full rounded-xl border border-linea bg-white px-2.5 font-extrabold"
                          value={g.d.nombre}
                          onChange={(e) => cambiar(g.clave, { nombre: e.target.value })}
                          aria-label="Nombre del cliente"
                        />
                      ) : (
                        <p className="font-extrabold">{g.d.accion === "vincular" ? clientes.find((c) => c.id === g.d.cliente_id)?.nombre ?? g.nombre : g.nombre}</p>
                      )}
                      <p className="mt-0.5 truncate text-xs font-semibold text-suave" title={g.variantes.join(" · ")}>
                        {g.viajes.toLocaleString("es-PY")} viajes · {g.variantes.join(" · ")}
                      </p>
                    </div>
                    <select
                      className="min-h-[40px] rounded-xl border border-linea bg-white px-2 text-sm font-bold"
                      value={g.d.accion === "vincular" ? g.d.cliente_id : g.d.accion}
                      onChange={(e) => {
                        const v = e.target.value;
                        if (v === "crear" || v === "nada") cambiar(g.clave, { accion: v });
                        else cambiar(g.clave, { accion: "vincular", cliente_id: v });
                      }}
                    >
                      <option value="crear">Crear cliente nuevo</option>
                      <option value="nada">No crear (queda como texto)</option>
                      {clientes.length ? (
                        <optgroup label="Es un cliente que ya existe">
                          {clientes.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.nombre}
                            </option>
                          ))}
                        </optgroup>
                      ) : null}
                    </select>
                    {g.d.accion === "crear" ? (
                      <select
                        className="min-h-[40px] rounded-xl border border-linea bg-white px-2 text-sm font-bold"
                        value={g.d.tipo}
                        onChange={(e) => cambiar(g.clave, { tipo: e.target.value })}
                        aria-label="Tipo de cliente"
                      >
                        {LISTA_TIPOS.map((t) => (
                          <option key={t.valor} value={t.valor}>
                            {t.nombre}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span className="hidden lg:block" />
                    )}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {leido.tarifarios.length ? (
            <section className="card space-y-2">
              <label className="flex items-start gap-3">
                <input type="checkbox" className="mt-1 h-5 w-5 accent-brand" checked={conTarifarios} onChange={(e) => setConTarifarios(e.target.checked)} />
                <span>
                  <span className="block font-extrabold">Importar también los tarifarios (en dólares)</span>
                  <span className="text-sm font-semibold text-suave">
                    {leido.tarifarios.map((t) => `${t.hoja} → ${t.cliente || "general"} (${t.filas.length} recorridos)`).join(" · ")}
                  </span>
                </span>
              </label>
            </section>
          ) : null}

          <section className="card space-y-3">
            <p className="text-sm font-semibold text-suave">
              Conductor y móvil se vinculan solos cuando coinciden con los choferes y vehículos de la app; si no, quedan escritos
              igual que en la planilla. Los viajes de días pasados quedan como Finalizados y los que dicen &quot;cancelado&quot;,
              como Cancelados.
            </p>
            <button type="button" className="btn-primary w-full sm:w-auto" disabled={!elegidos.length || importando} onClick={importar}>
              {importando ? paso : `Importar ${elegidos.length.toLocaleString("es-PY")} viajes`}
            </button>
            {progreso ? (
              <div className="space-y-1">
                <div className="h-3 overflow-hidden rounded-full bg-neutro-suave">
                  <div className="h-full bg-marca transition-all" style={{ width: `${(progreso.hechos / progreso.total) * 100}%` }} />
                </div>
                <p className="text-sm font-semibold text-suave">
                  {progreso.hechos.toLocaleString("es-PY")} de {progreso.total.toLocaleString("es-PY")} viajes
                </p>
              </div>
            ) : null}
            {resumen ? (
              <div className="rounded-xl bg-ok-suave px-3 py-2 text-sm font-bold text-ok">
                <p className="flex items-center gap-2">
                  <CheckCircle2 size={18} /> Listo: {resumen.join(" · ")}.
                </p>
                <p className="mt-1 flex flex-wrap gap-3">
                  <Link href="/agenda/viajes" className="underline">Ver los viajes de hoy</Link>
                  <Link href="/agenda/clientes" className="underline">Revisar clientes</Link>
                  <Link href="/agenda/tarifas" className="underline">Ver tarifario</Link>
                </p>
              </div>
            ) : null}
          </section>
        </>
      ) : null}
    </div>
  );
}
