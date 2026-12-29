import { Fragment } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowRight, CalendarDays, Car, Database, Info, Plus, Ticket, UserRound } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { perfilActual, tienePermiso } from "@/lib/permisos";
import { ESTADOS, LISTA_ESTADOS, esEstado, esFecha, fechaLarga, horaCorta, hoyPy, normalizar, type Viaje, NOMBRE_SERVICIO, servicioDe } from "@/lib/viajes";
import Encabezado from "@/components/ui/Encabezado";
import Etiqueta from "@/components/ui/Etiqueta";
import Kpi from "@/components/ui/Kpi";
import Vacio from "@/components/ui/Vacio";
import Aviso from "@/components/ui/Aviso";
import AgendaNav from "../AgendaNav";
import SelectorFecha from "./SelectorFecha";
import EstadoRapido from "./EstadoRapido";
import CopiarDia from "./CopiarDia";
import MensajesChoferes from "./MensajesChoferes";
import EnviarChofer, { type DatosEnvio } from "./EnviarChofer";
import GenerarViajes from "../tramos/GenerarViajes";

export const dynamic = "force-dynamic";

/** Traslados del mismo conductor o móvil a menos de 40 minutos: posible cruce. */
function cruces(viajes: Viaje[]): Map<string, string> {
  const res = new Map<string, string>();
  const activos = viajes.filter((v) => v.hora && v.estado !== "cancelado");
  const min = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));
  for (let i = 0; i < activos.length; i++)
    for (let j = i + 1; j < activos.length; j++) {
      const a = activos[i];
      const b = activos[j];
      if (Math.abs(min(a.hora!) - min(b.hora!)) >= 40) continue;
      const mismoCond = a.conductor && normalizar(a.conductor) === normalizar(b.conductor);
      const mismoMovil = a.movil && normalizar(a.movil) === normalizar(b.movil);
      const mismoRecorrido = normalizar(a.desde) === normalizar(b.desde) && normalizar(a.hasta) === normalizar(b.hasta);
      if ((mismoCond || mismoMovil) && !mismoRecorrido) {
        const q = mismoCond ? "conductor" : "móvil";
        res.set(a.id, `Mismo ${q} a las ${horaCorta(b.hora)}`);
        res.set(b.id, `Mismo ${q} a las ${horaCorta(a.hora)}`);
      }
    }
  return res;
}

function horaPy(): string {
  return new Intl.DateTimeFormat("es-PY", { timeZone: "America/Asuncion", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date());
}

export default async function ViajesPage({
  searchParams,
}: {
  searchParams: { fecha?: string; estado?: string; q?: string };
}) {
  const hoy = hoyPy();
  const fecha = esFecha(searchParams.fecha) ? searchParams.fecha : hoy;
  const filtroEstado = esEstado(searchParams.estado) ? searchParams.estado : "";
  const q = normalizar(searchParams.q);
  const supabase = createClient();
  const yo = await perfilActual(supabase);
  const puedeAnular = tienePermiso(yo, "puede_anular_traslados");

  const leer = () =>
    supabase
      .from("agenda_viajes")
      .select("*")
      .eq("fecha", fecha)
      .order("hora", { ascending: true, nullsFirst: false })
      .order("creado_en");
  let { data, error } = await leer();

  // Hoy: los asignados cuya hora ya llegó pasan solos a "En curso"
  if (!error && fecha === hoy) {
    const ahora = horaPy();
    const llegaron = ((data || []) as Viaje[]).filter((v) => v.estado === "asignado" && v.hora && v.hora.slice(0, 5) <= ahora);
    if (llegaron.length) {
      const ids = llegaron.map((v) => v.id);
      await supabase.from("agenda_viajes").update({ estado: "en_curso", actualizado_en: new Date().toISOString() }).in("id", ids);
      await supabase.from("agenda_viaje_eventos").insert(ids.map((id) => ({ viaje_id: id, detalle: "Estado: Asignado → En curso (automático, llegó la hora)", por: yo?.id ?? null })));
      ({ data, error } = await leer());
    }
  }

  const todos = (data || []) as Viaje[];
  const viajes = todos.filter(
    (v) =>
      (!filtroEstado || v.estado === filtroEstado) &&
      (!q || normalizar(`${v.empresa} ${v.conductor} ${v.movil} ${v.pasajeros} ${v.desde} ${v.hasta} ${v.vuelo ?? ""}`).includes(q))
  );
  viajes.sort((a, b) => Number(a.estado === "cancelado") - Number(b.estado === "cancelado"));
  const primerCancelado = viajes.findIndex((v) => v.estado === "cancelado");
  const alertas = cruces(todos);
  const activos = todos.filter((v) => v.estado !== "cancelado");
  const sinAsignar = activos.filter((v) => v.estado === "pendiente").length;
  const enCurso = activos.filter((v) => v.estado === "en_curso").length;
  const finalizados = activos.filter((v) => v.estado === "finalizado").length;

  // Datos para mandar al chofer y para saber quién cargó cada traslado
  const ids = todos.map((v) => v.id);
  const lugarIds = Array.from(new Set(todos.flatMap((v) => [v.desde_lugar_id, v.hasta_lugar_id]).filter(Boolean))) as string[];
  const personas = Array.from(new Set(todos.flatMap((v) => [v.chofer_id, v.creado_por]).filter(Boolean))) as string[];
  const { count: nHorarios } = await supabase.from("agenda_horarios").select("id", { count: "exact", head: true }).eq("activo", true);
  const [{ data: vps }, { data: lugs }, { data: pers }] = await Promise.all([
    ids.length
      ? supabase.from("agenda_viaje_pasajeros").select("viaje_id, orden, agenda_pasajeros(nombre, direccion, ubicacion, telefono)").in("viaje_id", ids)
      : Promise.resolve({ data: [] }),
    lugarIds.length ? supabase.from("agenda_lugares").select("id, ubicacion").in("id", lugarIds) : Promise.resolve({ data: [] }),
    personas.length ? supabase.from("perfiles").select("id, nombre_completo, telefono").in("id", personas) : Promise.resolve({ data: [] }),
  ]);
  const persona = new Map(((pers || []) as { id: string; nombre_completo: string | null; telefono: string | null }[]).map((p) => [p.id, p]));
  const ubic = new Map(((lugs || []) as { id: string; ubicacion: string | null }[]).map((l) => [l.id, l.ubicacion]));
  const fmt = new Intl.DateTimeFormat("es-PY", { timeZone: "America/Asuncion", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  function envio(v: Viaje): DatosEnvio {
    const pax = ((vps || []) as unknown as { viaje_id: string; orden: number; agenda_pasajeros: { nombre: string; direccion: string | null; ubicacion: string | null; telefono: string | null } | null }[])
      .filter((x) => x.viaje_id === v.id && x.agenda_pasajeros)
      .sort((a, b) => a.orden - b.orden)
      .map((x) => x.agenda_pasajeros!);
    return {
      telefono: v.chofer_id ? persona.get(v.chofer_id)?.telefono ?? null : null,
      esUsuario: Boolean(v.chofer_id),
      pasajeros: pax,
      desdeUbicacion: v.desde_lugar_id ? ubic.get(v.desde_lugar_id) ?? null : null,
      hastaUbicacion: v.hasta_lugar_id ? ubic.get(v.hasta_lugar_id) ?? null : null,
    };
  }
  const quienCargo = (v: Viaje) =>
    `Cargado por ${(v.creado_por && persona.get(v.creado_por)?.nombre_completo) || "la planilla (importado)"}${v.creado_en ? ` el ${fmt.format(new Date(v.creado_en))}` : ""}. Tocá la hora para ver el historial de cambios.`;

  const link = (extra: Record<string, string>) => {
    const p = new URLSearchParams({ fecha, ...(filtroEstado ? { estado: filtroEstado } : {}), ...extra });
    for (const [k, v] of Array.from(p.entries())) if (!v) p.delete(k);
    return `/agenda/viajes?${p}`;
  };
  const estiloFila = (v: Viaje) =>
    v.estado === "cancelado" ? "bg-neutro-suave/60 text-tenue line-through decoration-error/60" : v.estado === "pendiente" ? "bg-error-suave" : "";

  return (
    <div className="space-y-5">
      <Encabezado titulo="Traslados" subtitulo="Agenda del día" />

      <AgendaNav />

      {error ? (
        <Aviso tono="alerta" icono={<Database size={20} />} titulo="Falta preparar la base de datos">
          Hay que correr las migraciones de la agenda en Supabase.
        </Aviso>
      ) : null}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi etiqueta="Traslados del día" valor={String(activos.length)} />
        <Kpi etiqueta="Sin asignar" valor={String(sinAsignar)} punto={sinAsignar ? "bg-error" : "bg-ok"} />
        <Kpi etiqueta="En curso" valor={String(enCurso)} punto="bg-oro" />
        <Kpi etiqueta="Finalizados" valor={String(finalizados)} punto="bg-ok" />
      </div>

      <div className="flex flex-wrap gap-2">
        <Link href={`/agenda/viajes/nuevo?fecha=${fecha}`} className="btn-primary">
          <Plus size={20} strokeWidth={2.6} /> Nuevo traslado
        </Link>
        {nHorarios ? <GenerarViajes hoy={fecha} fecha={fecha} /> : null}
        {activos.length ? <CopiarDia fecha={fecha} /> : null}
        {activos.length ? <MensajesChoferes fecha={fecha} viajes={activos} /> : null}
      </div>

      {/* Fecha (queda fija arriba al bajar) */}
      <div className="sticky top-0 z-30 -mx-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-linea bg-fondo/95 px-4 py-3 backdrop-blur lg:mx-0 lg:rounded-2xl lg:border lg:px-5">
        <SelectorFecha fecha={fecha} hoy={hoy} />
        <p className="font-display text-xl font-extrabold lg:text-2xl">
          {fechaLarga(fecha)}
          {fecha === hoy ? <span className="ml-2 align-middle text-sm font-extrabold text-brand-dark">· HOY</span> : null}
        </p>
      </div>

      <form className="flex flex-wrap items-center gap-2" action="/agenda/viajes">
        <input type="hidden" name="fecha" value={fecha} />
        {filtroEstado ? <input type="hidden" name="estado" value={filtroEstado} /> : null}
        <input name="q" defaultValue={searchParams.q ?? ""} placeholder="Buscar cliente, conductor, móvil, pasajero…" autoComplete="off" className="field min-w-[16rem] max-w-md flex-1" />
        <div className="sin-barra -mx-4 flex w-full gap-2 overflow-x-auto px-4 py-1 lg:mx-0 lg:px-0 xl:w-auto">
          <Link href={link({ estado: "", q: searchParams.q ?? "" })} className={!filtroEstado ? "chip-on" : "chip"}>
            Todos
          </Link>
          {LISTA_ESTADOS.map((e) => (
            <Link key={e.valor} href={link({ estado: e.valor, q: searchParams.q ?? "" })} className={filtroEstado === e.valor ? "chip-on" : "chip"}>
              {e.nombre}
            </Link>
          ))}
        </div>
      </form>

      {viajes.length === 0 ? (
        !error ? (
          <Vacio icono={<CalendarDays size={26} />} titulo={todos.length ? "Ningún traslado con ese filtro" : "No hay traslados cargados este día"} />
        ) : null
      ) : (
        <>
          {/* Computadora: tabla */}
          <div className="hidden overflow-x-auto rounded-tarjeta bg-white shadow-suave xl:block">
            <table className="w-full text-left text-sm">
              <thead className="border-b-2 border-tinta/25 text-xs font-extrabold uppercase tracking-wide text-suave">
                <tr>
                  <th className="px-3 py-3">Hora</th>
                  <th className="px-3 py-3">Cliente</th>
                  <th className="px-3 py-3">Conductor</th>
                  <th className="px-3 py-3">Móvil</th>
                  <th className="px-3 py-3">Pasajeros</th>
                  <th className="px-3 py-3">Desde</th>
                  <th className="px-3 py-3">Hasta</th>
                  <th className="px-3 py-3">Estado</th>
                </tr>
              </thead>
              <tbody>
                {viajes.map((v, i) => (
                  <Fila key={v.id} separador={i === primerCancelado} cancelados={viajes.length - primerCancelado}>
                    <tr className={`border-b-2 border-tinta/15 align-top last:border-0 ${estiloFila(v)}`}>
                      <td className="whitespace-nowrap px-3 py-3">
                        <Link href={`/agenda/viajes/${v.id}`} className="font-display text-base font-extrabold text-tinta hover:text-brand">
                          {horaCorta(v.hora)}
                        </Link>
                        <span title={quienCargo(v)} className="ml-1 inline-block cursor-help align-middle text-tenue">
                          <Info size={14} />
                        </span>
                        <Link href={`/imprimir/voucher/${v.id}`} title="Voucher" className="ml-1 inline-block align-middle text-tenue hover:text-brand">
                          <Ticket size={14} />
                        </Link>
                      </td>
                      <td className="px-3 py-3 font-extrabold">{v.empresa ?? "—"}</td>
                      <td className="px-3 py-3">
                        {v.conductor ?? (v.estado === "cancelado" ? "—" : <SinAsignar />)}
                        {alertas.has(v.id) && v.estado !== "cancelado" ? (
                          <span className="mt-0.5 flex items-center gap-1 text-xs font-bold text-error">
                            <AlertTriangle size={13} /> {alertas.get(v.id)}
                          </span>
                        ) : null}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3">{v.movil ?? "—"}</td>
                      <td className="max-w-[260px] px-3 py-3">
                        <Link href={`/agenda/viajes/${v.id}`} className="hover:text-brand">
                          {v.pasajeros ?? "—"}
                        </Link>
                        {v.vuelo ? <span className="block text-xs font-extrabold text-brand-dark">Vuelo {v.vuelo}</span> : null}
                        <span className="block text-[11px] font-bold uppercase tracking-wide text-tenue">{NOMBRE_SERVICIO[servicioDe(v)]}</span>
                        {v.notas ? <span className="block text-xs text-suave">{v.notas}</span> : null}
                      </td>
                      <td className="px-3 py-3">{v.desde ?? "—"}</td>
                      <td className="px-3 py-3">
                        {v.hasta ?? "—"}
                        {v.espera ? <span className="block text-xs text-suave">Espera: {v.espera}</span> : null}
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex flex-col items-start gap-1.5">
                          <EstadoRapido id={v.id} estado={v.estado} puedeAnular={puedeAnular} />
                          {v.conductor && v.estado === "asignado" ? <EnviarChofer viaje={v} datos={envio(v)} /> : null}
                        </div>
                      </td>
                    </tr>
                  </Fila>
                ))}
              </tbody>
            </table>
          </div>

          {/* Celular: tarjetas */}
          <ul className="space-y-3 md:grid md:grid-cols-2 md:items-start md:gap-3 md:space-y-0 xl:hidden">
            {viajes.map((v, i) => (
              <Fragment key={v.id}>
              {i === primerCancelado ? (
                <li className="pt-5 text-xs font-extrabold uppercase tracking-wide text-error md:col-span-2">Cancelados · quedan como registro</li>
              ) : null}
              <li
                className={`card space-y-2 p-4 ${
                  v.estado === "cancelado" ? "bg-neutro-suave text-tenue" : v.estado === "pendiente" ? "bg-error-suave ring-2 ring-error" : ""
                }`}
              >
                <Link href={`/agenda/viajes/${v.id}`} className={`block space-y-1.5 ${v.estado === "cancelado" ? "line-through" : ""}`}>
                  <span className="flex items-center justify-between gap-2">
                    <span className="font-display text-2xl font-extrabold leading-none">{horaCorta(v.hora)}</span>
                    <Etiqueta tono={ESTADOS[v.estado].tono}>{ESTADOS[v.estado].nombre}</Etiqueta>
                  </span>
                  <span className="block font-extrabold">{v.empresa ?? "—"}</span>
                  <span className="block text-sm">
                    {v.pasajeros ?? "—"}
                    {v.vuelo ? <span className="ml-2 text-xs font-extrabold text-brand-dark">Vuelo {v.vuelo}</span> : null}
                    <span className="ml-2 text-[11px] font-bold uppercase tracking-wide text-tenue">{NOMBRE_SERVICIO[servicioDe(v)]}</span>
                  </span>
                  <span className="flex flex-wrap items-center gap-1 text-sm font-bold text-suave">
                    {v.desde ?? "—"} <ArrowRight size={14} /> {v.hasta ?? "—"}
                  </span>
                  <span className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
                    <span className="inline-flex items-center gap-1">
                      <UserRound size={15} className="text-brand" />
                      {v.conductor ?? (v.estado === "cancelado" ? "—" : <SinAsignar />)}
                    </span>
                    {v.movil ? (
                      <span className="inline-flex items-center gap-1">
                        <Car size={15} className="text-brand" /> {v.movil}
                      </span>
                    ) : null}
                  </span>
                  {alertas.has(v.id) && v.estado !== "cancelado" ? (
                    <span className="flex items-center gap-1 text-xs font-bold text-error">
                      <AlertTriangle size={13} /> {alertas.get(v.id)}
                    </span>
                  ) : null}
                </Link>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex-1">
                    <EstadoRapido id={v.id} estado={v.estado} puedeAnular={puedeAnular} />
                  </div>
                  {v.conductor && v.estado === "asignado" ? <EnviarChofer viaje={v} datos={envio(v)} /> : null}
                </div>
                <p className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-tenue"><span>{quienCargo(v).split(". ")[0]}</span><Link href={`/imprimir/voucher/${v.id}`} className="inline-flex items-center gap-1 font-extrabold text-brand-dark"><Ticket size={13} /> Voucher</Link></p>
              </li>
              </Fragment>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

/** Cartel de "sin asignar" en rojo que titila. */
function SinAsignar() {
  return <span className="titila inline-block rounded-lg bg-error px-2 py-0.5 text-xs font-extrabold uppercase text-white">Sin asignar</span>;
}

/** Antes del primer cancelado, una fila que separa: quedan como registro. */
function Fila({ separador, cancelados, children }: { separador: boolean; cancelados: number; children: React.ReactNode }) {
  return (
    <>
      {separador ? (
        <tr>
          <td colSpan={8} className="bg-neutro-suave px-3 py-2 text-xs font-extrabold uppercase tracking-wide text-suave">
            Cancelados ({cancelados}) · quedan como registro, fuera de la agenda del día
          </td>
        </tr>
      ) : null}
      {children}
    </>
  );
}
