import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowDown, ArrowUp, Clock, MapPin, Trash2, UserRound } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { linkMapa } from "@/lib/agenda";
import { hoyPy, horaCorta } from "@/lib/viajes";
import { SENTIDOS, horaParada, textoDias, turnoDelDia, type Horario, type Parada, type Tramo } from "@/lib/tramos";
import Encabezado from "@/components/ui/Encabezado";
import Etiqueta from "@/components/ui/Etiqueta";
import TramoForm from "../TramoForm";
import ParadaForm from "../ParadaForm";
import HorarioForm from "../HorarioForm";
import GenerarViajes from "../GenerarViajes";
import { cargarSugerencias } from "../../viajes/sugerencias";
import { alternarHorario, alternarTramo, eliminarHorario, eliminarParada, eliminarTramo, moverParada } from "../actions";

export const dynamic = "force-dynamic";

export default async function TramoPage({ params }: { params: { id: string } }) {
  const supabase = createClient();
  const { data } = await supabase.from("agenda_tramos").select("*").eq("id", params.id).maybeSingle();
  if (!data) notFound();
  const tramo = data as Tramo;
  const hoy = hoyPy();
  const [{ data: ps }, { data: hs }, { data: cs }, { data: ss }, { data: pax }, sug] = await Promise.all([
    supabase.from("agenda_tramo_paradas").select("*").eq("tramo_id", tramo.id).order("orden"),
    supabase.from("agenda_horarios").select("*").eq("tramo_id", tramo.id).order("hora"),
    supabase.from("agenda_clientes").select("id, nombre, tipo").order("nombre"),
    supabase.from("agenda_sedes").select("id, cliente_id, nombre").eq("activo", true),
    supabase.from("agenda_pasajeros").select("id, nombre, parada_id, turno").eq("cliente_id", tramo.cliente_id).eq("activo", true).order("nombre"),
    cargarSugerencias(),
  ]);
  const paradas = (ps || []) as Parada[];
  const horarios = (hs || []) as Horario[];
  const cliente = (cs || []).find((c) => c.id === tramo.cliente_id);
  const pasajeros = (pax || []).filter((p) => paradas.some((x) => x.id === p.parada_id));
  const primeraEntrada = horarios.find((h) => h.sentido === "entrada" && h.activo);

  return (
    <div className="space-y-5">
      <Encabezado
        volver="/agenda/tramos"
        titulo={tramo.nombre}
        subtitulo={
          <span className="inline-flex flex-wrap items-center gap-2">
            {cliente?.nombre}
            {!tramo.activo ? <Etiqueta>Inactivo</Etiqueta> : null}
          </span>
        }
      />

      {/* Paradas */}
      <section className="space-y-3">
        <h2 className="px-1 font-display text-lg font-extrabold">
          Paradas <span className="text-tenue">· en orden de entrada a la planta</span>
        </h2>
        {paradas.length ? (
          <ol className="card divide-y divide-linea p-0">
            {paradas.map((p, i) => {
              const mapa = linkMapa(p.ubicacion, p.direccion);
              const hr = primeraEntrada ? horaParada(primeraEntrada.hora, p.minutos) : null;
              return (
                <li key={p.id} className="flex items-start gap-3 p-4">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-suave font-extrabold text-brand-dark">
                    {i + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-extrabold">
                      {p.nombre}
                      {p.minutos !== null ? (
                        <span className="ml-2 text-sm font-bold text-suave">
                          +{p.minutos} min{hr ? ` · ${hr}` : ""}
                        </span>
                      ) : null}
                    </p>
                    <p className="text-sm font-semibold text-suave">
                      {p.direccion ?? "Sin referencia"}
                      {mapa ? (
                        <>
                          {" · "}
                          <a href={mapa} target="_blank" rel="noopener" className="font-bold text-brand-dark underline">
                            Ver mapa
                          </a>
                        </>
                      ) : null}
                    </p>
                    <details className="mt-2">
                      <summary className="cursor-pointer text-sm font-bold text-brand-dark">Editar</summary>
                      <div className="mt-3">
                        <ParadaForm tramoId={tramo.id} parada={p} />
                        <form action={eliminarParada} className="mt-2">
                          <input type="hidden" name="id" value={p.id} />
                          <button className="btn-chico bg-error-suave text-error">
                            <Trash2 size={14} /> Quitar parada
                          </button>
                        </form>
                      </div>
                    </details>
                  </div>
                  <div className="flex flex-col gap-1">
                    {(["arriba", "abajo"] as const).map((dir) => (
                      <form key={dir} action={moverParada}>
                        <input type="hidden" name="id" value={p.id} />
                        <input type="hidden" name="tramo_id" value={tramo.id} />
                        <input type="hidden" name="dir" value={dir} />
                        <button
                          className="flex h-8 w-8 items-center justify-center rounded-lg bg-neutro-suave text-suave disabled:opacity-30"
                          disabled={(dir === "arriba" && i === 0) || (dir === "abajo" && i === paradas.length - 1)}
                          aria-label={dir === "arriba" ? "Subir" : "Bajar"}
                        >
                          {dir === "arriba" ? <ArrowUp size={16} /> : <ArrowDown size={16} />}
                        </button>
                      </form>
                    ))}
                  </div>
                </li>
              );
            })}
          </ol>
        ) : null}
        <div className="card">
          <h3 className="mb-3 flex items-center gap-2 font-extrabold">
            <MapPin size={18} className="text-brand" /> Agregar parada
          </h3>
          <ParadaForm tramoId={tramo.id} />
        </div>
      </section>

      {/* Horarios */}
      <section className="space-y-3">
        <h2 className="px-1 font-display text-lg font-extrabold">Horarios</h2>
        {horarios.length ? (
          <ul className="space-y-2">
            {horarios.map((h) => {
              const hoyToca = turnoDelDia(h, hoy);
              return (
                <li key={h.id} className={`card ${h.activo ? "" : "opacity-60"}`}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="flex flex-wrap items-center gap-2">
                        <span className="font-display text-2xl font-extrabold leading-none">{horaCorta(h.hora)}</span>
                        <Etiqueta tono={h.sentido === "entrada" ? "marca" : "neutro"}>{SENTIDOS[h.sentido].nombre}</Etiqueta>
                        <Etiqueta>{textoDias(h.dias)}</Etiqueta>
                        {!h.activo ? <Etiqueta tono="alerta">Pausado</Etiqueta> : null}
                      </p>
                      <p className="mt-1.5 flex flex-wrap items-center gap-x-3 text-sm font-semibold">
                        <span className="inline-flex items-center gap-1">
                          <UserRound size={15} className="text-brand" /> {h.conductor ?? "Sin conductor"}
                          {h.movil ? ` · ${h.movil}` : ""}
                        </span>
                        {h.conductor_alt ? (
                          <span className="text-suave">
                            rota con {h.conductor_alt}
                            {h.movil_alt ? ` · ${h.movil_alt}` : ""} — hoy le toca a <b className="text-tinta">{hoyToca.conductor}</b>
                          </span>
                        ) : null}
                      </p>
                    </div>
                    <div className="flex gap-1">
                      <form action={alternarHorario}>
                        <input type="hidden" name="id" value={h.id} />
                        <input type="hidden" name="activo" value={String(h.activo)} />
                        <button className="btn-chico bg-neutro-suave text-suave">{h.activo ? "Pausar" : "Activar"}</button>
                      </form>
                      <form action={eliminarHorario}>
                        <input type="hidden" name="id" value={h.id} />
                        <button className="btn-chico bg-error-suave text-error" aria-label="Quitar horario">
                          <Trash2 size={14} />
                        </button>
                      </form>
                    </div>
                  </div>
                  <details className="mt-3">
                    <summary className="cursor-pointer text-sm font-bold text-brand-dark">Editar</summary>
                    <div className="mt-3">
                      <HorarioForm tramoId={tramo.id} horario={h} conductores={sug.conductores} moviles={sug.moviles} />
                    </div>
                  </details>
                </li>
              );
            })}
          </ul>
        ) : null}
        <div className="card">
          <h3 className="mb-3 flex items-center gap-2 font-extrabold">
            <Clock size={18} className="text-brand" /> Agregar horario
          </h3>
          <HorarioForm tramoId={tramo.id} conductores={sug.conductores} moviles={sug.moviles} />
        </div>
      </section>

      {horarios.length ? <GenerarViajes hoy={hoy} tramoId={tramo.id} /> : null}

      {/* Pasajeros */}
      <section className="card space-y-2">
        <h2 className="font-display text-lg font-extrabold">
          Pasajeros del tramo <span className="text-tenue">· {pasajeros.length}</span>
        </h2>
        {pasajeros.length ? (
          <ul className="grid gap-1 text-sm sm:grid-cols-2">
            {pasajeros.map((p) => (
              <li key={p.id}>
                <Link href={`/agenda/pasajeros/${p.id}`} className="font-bold hover:text-brand">
                  {p.nombre}
                </Link>
                <span className="text-suave"> · {paradas.find((x) => x.id === p.parada_id)?.nombre}{p.turno ? ` · ${p.turno}` : ""}</span>
              </li>
            ))}
          </ul>
        ) : null}
        <p className="text-sm font-semibold text-suave">
          La parada de cada pasajero se elige en su ficha, en{" "}
          <Link href={`/agenda/pasajeros?cliente=${tramo.cliente_id}`} className="font-extrabold text-brand underline">
            Pasajeros
          </Link>
          .
        </p>
      </section>

      {/* Datos del tramo */}
      <section className="space-y-3">
        <h2 className="px-1 font-display text-lg font-extrabold">Datos del tramo</h2>
        <TramoForm tramo={tramo} clientes={cs || []} sedes={ss || []} />
        <div className="flex flex-wrap gap-2">
          <form action={alternarTramo}>
            <input type="hidden" name="id" value={tramo.id} />
            <input type="hidden" name="activo" value={String(tramo.activo)} />
            <button className="btn-ghost">{tramo.activo ? "Desactivar tramo" : "Activar tramo"}</button>
          </form>
        </div>
        <details className="text-sm">
          <summary className="cursor-pointer font-bold text-error">Eliminar tramo</summary>
          <form action={eliminarTramo} className="mt-2 flex flex-wrap items-center gap-2">
            <input type="hidden" name="id" value={tramo.id} />
            <span className="font-semibold text-suave">Se borran sus paradas y horarios. Los traslados ya generados quedan.</span>
            <button className="btn-chico bg-error-suave text-error">Sí, eliminar</button>
          </form>
        </details>
      </section>
    </div>
  );
}
