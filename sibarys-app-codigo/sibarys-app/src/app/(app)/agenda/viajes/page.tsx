import Link from "next/link";
import { AlertTriangle, ArrowRight, CalendarDays, Car, Database, Plus, UserRound } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { ESTADOS, LISTA_ESTADOS, esEstado, esFecha, fechaLarga, horaCorta, hoyPy, normalizar, type Viaje } from "@/lib/viajes";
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
import CopiarViaje from "./CopiarViaje";
import GenerarViajes from "../tramos/GenerarViajes";

export const dynamic = "force-dynamic";

/** Viajes del mismo conductor o móvil a menos de 40 minutos: posible cruce. */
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
      // Mismo recorrido a la misma hora = el mismo viaje con varios pasajeros, no es cruce
      const mismoRecorrido = normalizar(a.desde) === normalizar(b.desde) && normalizar(a.hasta) === normalizar(b.hasta);
      if ((mismoCond || mismoMovil) && !mismoRecorrido) {
        const q = mismoCond ? "conductor" : "móvil";
        res.set(a.id, `Mismo ${q} a las ${horaCorta(b.hora)}`);
        res.set(b.id, `Mismo ${q} a las ${horaCorta(a.hora)}`);
      }
    }
  return res;
}

export default async function ViajesPage({
  searchParams,
}: {
  searchParams: { fecha?: string; estado?: string; cliente?: string; q?: string };
}) {
  const fecha = esFecha(searchParams.fecha) ? searchParams.fecha : hoyPy();
  const filtroEstado = esEstado(searchParams.estado) ? searchParams.estado : "";
  const q = normalizar(searchParams.q);
  const supabase = createClient();
  const { data, error } = await supabase
    .from("agenda_viajes")
    .select("*")
    .eq("fecha", fecha)
    .order("hora", { ascending: true, nullsFirst: false })
    .order("creado_en");
  const todos = (data || []) as Viaje[];
  const viajes = todos.filter(
    (v) =>
      (!filtroEstado || v.estado === filtroEstado) &&
      (!q || normalizar(`${v.empresa} ${v.conductor} ${v.movil} ${v.pasajeros} ${v.desde} ${v.hasta}`).includes(q))
  );
  // Cancelados al final: quedan como registro, pero fuera de la agenda del día
  viajes.sort((a, b) => Number(a.estado === "cancelado") - Number(b.estado === "cancelado"));
  const primerCancelado = viajes.findIndex((v) => v.estado === "cancelado");
  const alertas = cruces(todos);
  const activos = todos.filter((v) => v.estado !== "cancelado");
  const sinAsignar = activos.filter((v) => v.estado === "pendiente").length;
  const enCurso = activos.filter((v) => v.estado === "en_curso").length;
  const finalizados = activos.filter((v) => v.estado === "finalizado").length;
  const link = (extra: Record<string, string>) => {
    const p = new URLSearchParams({ fecha, ...(filtroEstado ? { estado: filtroEstado } : {}), ...extra });
    for (const [k, v] of Array.from(p.entries())) if (!v) p.delete(k);
    return `/agenda/viajes?${p}`;
  };

  return (
    <div className="space-y-5">
      <Encabezado titulo="Viajes" subtitulo={<span>{fechaLarga(fecha)}</span>}>
        <SelectorFecha fecha={fecha} hoy={hoyPy()} />
      </Encabezado>
      <AgendaNav />

      {error ? (
        <Aviso tono="alerta" icono={<Database size={20} />} titulo="Falta preparar la base de datos">
          Hay que correr <b>migracion_agenda_02_viajes.sql</b> en Supabase para empezar a cargar viajes.
        </Aviso>
      ) : null}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi etiqueta="Viajes del día" valor={String(activos.length)} />
        <Kpi etiqueta="Sin asignar" valor={String(sinAsignar)} punto={sinAsignar ? "bg-alerta" : "bg-ok"} />
        <Kpi etiqueta="En curso" valor={String(enCurso)} punto="bg-oro" />
        <Kpi etiqueta="Finalizados" valor={String(finalizados)} punto="bg-ok" />
      </div>

      <div className="flex flex-wrap gap-2">
        <Link href={`/agenda/viajes/nuevo?fecha=${fecha}`} className="btn-primary">
          <Plus size={20} strokeWidth={2.6} /> Nuevo viaje
        </Link>
        <GenerarViajes hoy={fecha} fecha={fecha} />
        {activos.length ? <CopiarDia fecha={fecha} /> : null}
        {activos.length ? <MensajesChoferes fecha={fecha} viajes={activos} /> : null}
      </div>

      <form className="flex flex-wrap items-center gap-2" action="/agenda/viajes">
        <input type="hidden" name="fecha" value={fecha} />
        {filtroEstado ? <input type="hidden" name="estado" value={filtroEstado} /> : null}
        <input
          name="q"
          defaultValue={searchParams.q ?? ""}
          placeholder="Buscar empresa, conductor, móvil, pasajero…"
          className="field max-w-md flex-1"
        />
        <div className="sin-barra -mx-4 flex w-full gap-2 overflow-x-auto px-4 py-1 lg:mx-0 lg:w-auto lg:px-0">
          <Link href={link({ estado: "", q: searchParams.q ?? "" })} className={!filtroEstado ? "chip-on" : "chip"}>
            Todos
          </Link>
          {LISTA_ESTADOS.map((e) => (
            <Link
              key={e.valor}
              href={link({ estado: e.valor, q: searchParams.q ?? "" })}
              className={filtroEstado === e.valor ? "chip-on" : "chip"}
            >
              {e.nombre}
            </Link>
          ))}
        </div>
      </form>

      {viajes.length === 0 ? (
        !error ? (
          <Vacio
            icono={<CalendarDays size={26} />}
            titulo={todos.length ? "Ningún viaje con ese filtro" : "No hay viajes cargados este día"}
          />
        ) : null
      ) : (
        <>
          {/* Computadora: tabla como la planilla */}
          <div className="hidden overflow-x-auto rounded-tarjeta bg-white shadow-suave lg:block">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-linea text-xs font-extrabold uppercase tracking-wide text-suave">
                <tr>
                  <th className="px-3 py-3">Hora</th>
                  <th className="px-3 py-3">Empresa</th>
                  <th className="px-3 py-3">Conductor</th>
                  <th className="px-3 py-3">Móvil</th>
                  <th className="px-3 py-3">Pasajero</th>
                  <th className="px-3 py-3">Desde</th>
                  <th className="px-3 py-3">Hasta</th>
                  <th className="px-3 py-3">Estado</th>
                </tr>
              </thead>
              <tbody>
                {viajes.map((v, i) => (
                  <Fila key={v.id} separador={i === primerCancelado} cancelados={viajes.length - primerCancelado}>
                  <tr
                    className={`border-b border-linea/70 align-top last:border-0 ${
                      v.estado === "cancelado"
                        ? "bg-error-suave/60 text-error line-through decoration-error/40"
                        : v.estado === "pendiente"
                          ? "bg-alerta-suave/70"
                          : ""
                    }`}
                  >
                    <td className="whitespace-nowrap px-3 py-2.5">
                      <Link href={`/agenda/viajes/${v.id}`} className="font-display text-base font-extrabold text-tinta hover:text-brand">
                        {horaCorta(v.hora)}
                      </Link>
                    </td>
                    <td className="px-3 py-2.5 font-extrabold">{v.empresa ?? "—"}</td>
                    <td className="px-3 py-2.5">
                      {v.conductor ?? (v.estado === "cancelado" ? "—" : <SinAsignar />)}
                      {alertas.has(v.id) && v.estado !== "cancelado" ? (
                        <span className="mt-0.5 flex items-center gap-1 text-xs font-bold text-error">
                          <AlertTriangle size={13} /> {alertas.get(v.id)}
                        </span>
                      ) : null}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5">{v.movil ?? "—"}</td>
                    <td className="max-w-[260px] px-3 py-2.5">
                      <Link href={`/agenda/viajes/${v.id}`} className="hover:text-brand">
                        {v.pasajeros ?? "—"}
                      </Link>
                      {v.notas ? <span className="block text-xs text-suave">{v.notas}</span> : null}
                    </td>
                    <td className="px-3 py-2.5">{v.desde ?? "—"}</td>
                    <td className="px-3 py-2.5">
                      {v.hasta ?? "—"}
                      {v.espera ? <span className="block text-xs text-suave">Espera: {v.espera}</span> : null}
                    </td>
                    <td className="px-3 py-2.5 no-underline">
                      <div className="flex flex-col items-start gap-1.5">
                        <EstadoRapido id={v.id} estado={v.estado} />
                        {v.conductor && v.estado === "asignado" ? <CopiarViaje viaje={v} /> : null}
                      </div>
                    </td>
                  </tr>
                  </Fila>
                ))}
              </tbody>
            </table>
          </div>

          {/* Celular: tarjetas */}
          <ul className="space-y-3 lg:hidden">
            {viajes.map((v, i) => (
              <li
                key={v.id}
                className={`card space-y-2 p-4 ${
                  v.estado === "cancelado" ? "bg-error-suave text-error" : v.estado === "pendiente" ? "bg-alerta-suave ring-2 ring-alerta" : ""
                } ${i === primerCancelado ? "mt-8" : ""}`}
              >
                {i === primerCancelado ? (
                  <p className="-mt-1 text-xs font-extrabold uppercase tracking-wide text-error">
                    Cancelados · quedan como registro
                  </p>
                ) : null}
                <Link href={`/agenda/viajes/${v.id}`} className="block space-y-1.5">
                  <span className="flex items-center justify-between gap-2">
                    <span className="font-display text-2xl font-extrabold leading-none">{horaCorta(v.hora)}</span>
                    <Etiqueta tono={ESTADOS[v.estado].tono}>{ESTADOS[v.estado].nombre}</Etiqueta>
                  </span>
                  <span className="block font-extrabold">{v.empresa ?? "—"}</span>
                  <span className="block text-sm">{v.pasajeros ?? "—"}</span>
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
                <div className="flex items-center gap-2">
                  <div className="flex-1">
                    <EstadoRapido id={v.id} estado={v.estado} />
                  </div>
                  {v.conductor && v.estado === "asignado" ? <CopiarViaje viaje={v} /> : null}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

/** Cartel de "sin asignar" que titila para que no pase desapercibido. */
function SinAsignar() {
  return <span className="titila inline-block rounded-lg bg-alerta px-2 py-0.5 text-xs font-extrabold uppercase text-white">Sin asignar</span>;
}

/** Antes del primer cancelado, una fila que separa: quedan como registro. */
function Fila({ separador, cancelados, children }: { separador: boolean; cancelados: number; children: React.ReactNode }) {
  return (
    <>
      {separador ? (
        <tr>
          <td colSpan={8} className="bg-error-suave px-3 py-2 text-xs font-extrabold uppercase tracking-wide text-error">
            Cancelados ({cancelados}) · quedan como registro, fuera de la agenda del día
          </td>
        </tr>
      ) : null}
      {children}
    </>
  );
}
