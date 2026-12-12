import Link from "next/link";
import { ChevronRight, Database, Route } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { hoyPy } from "@/lib/viajes";
import { resumenHorario, type Horario, type Tramo } from "@/lib/tramos";
import Encabezado from "@/components/ui/Encabezado";
import Etiqueta from "@/components/ui/Etiqueta";
import Vacio from "@/components/ui/Vacio";
import Aviso from "@/components/ui/Aviso";
import AgendaNav from "../AgendaNav";
import TramoForm from "./TramoForm";
import GenerarViajes from "./GenerarViajes";

export const dynamic = "force-dynamic";

export default async function TramosPage({ searchParams }: { searchParams: { nuevo?: string; cliente?: string } }) {
  const supabase = createClient();
  const [{ data: ts, error }, { data: hs }, { data: ps }, { data: cs }, { data: ss }, { data: pax }] = await Promise.all([
    supabase.from("agenda_tramos").select("*").order("nombre"),
    supabase.from("agenda_horarios").select("*").order("hora"),
    supabase.from("agenda_tramo_paradas").select("id, tramo_id"),
    supabase.from("agenda_clientes").select("id, nombre, tipo").eq("activo", true).order("nombre"),
    supabase.from("agenda_sedes").select("id, cliente_id, nombre").eq("activo", true).order("nombre"),
    supabase.from("agenda_pasajeros").select("parada_id").eq("activo", true).not("parada_id", "is", null),
  ]);
  const soloCliente = searchParams.cliente ?? "";
  const tramos = ((ts || []) as Tramo[]).filter((t) => !soloCliente || t.cliente_id === soloCliente);
  const horarios = (hs || []) as Horario[];
  const clientes = cs || [];
  const nombreCliente = new Map(clientes.map((c) => [c.id, c.nombre]));
  const paradaTramo = new Map((ps || []).map((p) => [p.id, p.tramo_id]));
  const nParadas = (id: string) => (ps || []).filter((p) => p.tramo_id === id).length;
  const nPax = (id: string) => (pax || []).filter((p) => paradaTramo.get(p.parada_id) === id).length;

  // Agrupados por cliente
  const porCliente = new Map<string, Tramo[]>();
  for (const t of tramos) porCliente.set(t.cliente_id, [...(porCliente.get(t.cliente_id) ?? []), t]);
  const grupos = Array.from(porCliente.entries()).sort((a, b) =>
    (nombreCliente.get(a[0]) ?? "").localeCompare(nombreCliente.get(b[0]) ?? "")
  );
  const mostrarForm = searchParams.nuevo === "1" || (!error && tramos.length === 0);
  // Industriales primero en la lista de clientes
  const opciones = [...clientes].sort((a, b) => Number(b.tipo === "industrial") - Number(a.tipo === "industrial"));

  return (
    <div className="space-y-5">
      <Encabezado
        volver={soloCliente ? `/agenda/clientes/${soloCliente}` : "/agenda/clientes"}
        titulo="Tramos y horarios"
        subtitulo={soloCliente ? `${nombreCliente.get(soloCliente) ?? ""} · recorridos fijos, paradas y horarios` : "Recorridos fijos, paradas y horarios"}
      />
      <AgendaNav />

      {error ? (
        <Aviso tono="alerta" icono={<Database size={20} />} titulo="Falta preparar la base de datos">
          Hay que correr <b>migracion_agenda_03_tramos.sql</b> en Supabase.
        </Aviso>
      ) : null}

      {tramos.length ? <GenerarViajes hoy={hoyPy()} /> : null}

      {mostrarForm ? (
        <section>
          <h2 className="mb-2 px-1 font-display text-lg font-extrabold">Nuevo tramo</h2>
          <TramoForm clientes={opciones} sedes={ss || []} clienteInicial={soloCliente} />
        </section>
      ) : (
        <Link href={`/agenda/tramos?nuevo=1${soloCliente ? `&cliente=${soloCliente}` : ""}`} className="btn-primary w-full sm:w-auto">
          <Route size={20} strokeWidth={2.6} /> Nuevo tramo
        </Link>
      )}

      {grupos.length ? (
        grupos.map(([clienteId, lista]) => (
          <section key={clienteId} className="space-y-2">
            <h2 className="px-1 font-display text-lg font-extrabold">{nombreCliente.get(clienteId) ?? "Cliente"}</h2>
            <ul className="grid gap-3 lg:grid-cols-2">
              {lista.map((t) => {
                const hsT = horarios.filter((h) => h.tramo_id === t.id && h.activo);
                return (
                  <li key={t.id}>
                    <Link
                      href={`/agenda/tramos/${t.id}`}
                      className={`card flex items-start gap-3 transition hover:shadow-flotante ${t.activo ? "" : "opacity-60"}`}
                    >
                      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-brand-suave text-brand">
                        <Route size={22} strokeWidth={2.4} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-2">
                          <span className="font-display text-lg font-extrabold">{t.nombre}</span>
                          {!t.activo ? <Etiqueta>Inactivo</Etiqueta> : null}
                        </span>
                        <span className="block text-sm font-semibold text-suave">
                          {nParadas(t.id)} paradas · {nPax(t.id)} pasajeros
                        </span>
                        {hsT.length ? (
                          <span className="mt-1 flex flex-wrap gap-1">
                            {hsT.map((h) => (
                              <Etiqueta key={h.id} tono={h.sentido === "entrada" ? "marca" : "neutro"}>
                                {resumenHorario(h)}
                              </Etiqueta>
                            ))}
                          </span>
                        ) : (
                          <span className="block text-sm font-bold text-alerta">Sin horarios</span>
                        )}
                      </span>
                      <ChevronRight size={20} strokeWidth={2.4} className="mt-3 text-tenue" />
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        ))
      ) : !error && !mostrarForm ? (
        <Vacio icono={<Route size={26} />} titulo="Todavía no hay tramos" />
      ) : null}
    </div>
  );
}
