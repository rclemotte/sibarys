import Link from "next/link";
import { notFound } from "next/navigation";
import { MapPin, Route, Users } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { TIPOS_CLIENTE, linkMapa, type ClienteAgenda, type SedeAgenda, nombreTipo, opcionesTipo } from "@/lib/agenda";
import Encabezado from "@/components/ui/Encabezado";
import Etiqueta from "@/components/ui/Etiqueta";
import { alternarCliente, alternarSede, eliminarCliente } from "../../actions";
import { datosDelCliente } from "@/lib/clienteDatos";
import { cargarTiposExtra } from "@/lib/tiposCliente";
import UnirCliente from "../UnirCliente";
import ClienteForm from "../ClienteForm";
import SedeForm from "../SedeForm";
import { esSuperadmin, perfilActual, tienePermiso } from "@/lib/permisos";

export const dynamic = "force-dynamic";

export default async function ClientePage({ params }: { params: { id: string } }) {
  const supabase = createClient();
  const yo = await perfilActual(supabase);
  const puedeClientes = tienePermiso(yo, "puede_gestionar_clientes");
  const esSuper = esSuperadmin(yo?.rol);
  const { data } = await supabase.from("agenda_clientes").select("*").eq("id", params.id).maybeSingle();
  if (!data) notFound();
  const cliente = data as ClienteAgenda;
  const t = TIPOS_CLIENTE[cliente.tipo];
  const extras = await cargarTiposExtra(supabase);
  const [{ data: sedesData }, { count }, { data: otros }, { count: nViajes }, { count: nTramos }] = await Promise.all([
    supabase.from("agenda_sedes").select("*").eq("cliente_id", cliente.id).order("activo", { ascending: false }).order("nombre"),
    supabase.from("agenda_pasajeros").select("id", { count: "exact", head: true }).eq("cliente_id", cliente.id).eq("activo", true),
    supabase.from("agenda_clientes").select("id, nombre").neq("id", cliente.id).order("nombre"),
    supabase.from("agenda_viajes").select("id", { count: "exact", head: true }).eq("cliente_id", cliente.id),
    supabase.from("agenda_tramos").select("id", { count: "exact", head: true }).eq("cliente_id", cliente.id),
  ]);
  const sedes = (sedesData || []) as SedeAgenda[];
  const cargado = await datosDelCliente(supabase, cliente.id);
  const partes = [
    cargado.viajes ? `${cargado.viajes} traslados` : "",
    cargado.pasajeros ? `${cargado.pasajeros} pasajeros` : "",
    cargado.tarifas ? `${cargado.tarifas} tarifas` : "",
    cargado.tramos ? `${cargado.tramos} tramos` : "",
  ].filter(Boolean);

  return (
    <div className="space-y-5">
      <Encabezado
        volver="/agenda/clientes"
        titulo={cliente.nombre}
        subtitulo={
          <span className="inline-flex flex-wrap items-center gap-2">
            {nombreTipo(cliente, extras)}
            {!cliente.activo ? <Etiqueta>Inactivo</Etiqueta> : null}
          </span>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2">
        <Link href={`/agenda/pasajeros?cliente=${cliente.id}`} className="card flex items-center gap-3 transition hover:shadow-flotante">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-marca text-tinta">
            <Users size={22} strokeWidth={2.4} />
          </span>
          <span className="flex-1">
            <span className="block font-display text-lg font-extrabold">Pasajeros</span>
            <span className="block text-sm font-semibold text-suave">{count ?? 0} activos · nombre, apellido y domicilio</span>
          </span>
        </Link>
        <Link href={`/agenda/tramos?cliente=${cliente.id}`} className="card flex items-center gap-3 transition hover:shadow-flotante">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-suave text-brand">
            <Route size={22} strokeWidth={2.4} />
          </span>
          <span className="flex-1">
            <span className="block font-display text-lg font-extrabold">Tramos y horarios</span>
            <span className="block text-sm font-semibold text-suave">
              {nTramos ?? 0} tramos · recorridos fijos con paradas
            </span>
          </span>
        </Link>
      </div>

      {t.pideSede || sedes.length > 0 ? (
      <section className="space-y-3">
        <h2 className="px-1 font-display text-lg font-extrabold">{t.sedes}</h2>
        {sedes.length > 0 ? (
          <ul className="space-y-2">
            {sedes.map((s) => {
              const mapa = linkMapa(s.ubicacion, s.direccion);
              return (
                <li key={s.id} className={`card ${s.activo ? "" : "opacity-60"}`}>
                  <div className="flex items-start gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-suave text-brand">
                      <MapPin size={20} strokeWidth={2.4} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="font-extrabold">
                        {s.nombre} {!s.activo ? <Etiqueta>Inactiva</Etiqueta> : null}
                      </p>
                      <p className="text-sm font-semibold text-suave">
                        {[s.direccion, s.ciudad].filter(Boolean).join(" · ") || "Sin dirección"}
                        {mapa ? (
                          <>
                            {" · "}
                            <a href={mapa} target="_blank" rel="noopener" className="font-bold text-brand-dark underline">
                              Ver mapa
                            </a>
                          </>
                        ) : null}
                      </p>
                    </div>
                    <form action={alternarSede}>
                      <input type="hidden" name="id" value={s.id} />
                      <input type="hidden" name="activo" value={String(s.activo)} />
                      <button className="btn-chico">{s.activo ? "Desactivar" : "Activar"}</button>
                    </form>
                  </div>
                  <details className="mt-3">
                    <summary className="cursor-pointer text-sm font-bold text-brand-dark">Editar</summary>
                    <div className="mt-3">
                      <SedeForm clienteId={cliente.id} nombreSede={t.sede} sede={s} />
                    </div>
                  </details>
                </li>
              );
            })}
          </ul>
        ) : null}
        <div className="card">
          <h3 className="mb-3 font-extrabold">Agregar {t.sede.toLowerCase()}</h3>
          <SedeForm clienteId={cliente.id} nombreSede={t.sede} />
        </div>
      </section>
      ) : null}

      {puedeClientes ? (
      <>
      <section className="space-y-3">
        <h2 className="px-1 font-display text-lg font-extrabold">Datos del cliente</h2>
        <ClienteForm cliente={cliente} tipos={opcionesTipo(extras)} />
        <form action={alternarCliente}>
          <input type="hidden" name="id" value={cliente.id} />
          <input type="hidden" name="activo" value={String(cliente.activo)} />
          <button className="btn-ghost w-full sm:w-auto">
            {cliente.activo ? "Desactivar cliente" : "Activar cliente"}
          </button>
        </form>
      </section>

      <section className="card space-y-4">
        <div>
          <h2 className="font-display text-lg font-extrabold">Sumar clientes repetidos a este</h2>
          <p className="text-sm font-semibold text-suave">{nViajes ?? 0} viajes vinculados a este cliente.</p>
        </div>
        <UnirCliente id={cliente.id} nombre={cliente.nombre} otros={otros || []} />
        {!esSuper ? null : cargado.total > 0 ? (
          <p className="rounded-xl bg-fondo px-3 py-2 text-sm font-semibold text-suave">
            No se puede eliminar: tiene {partes.join(", ")} cargados. Si ya no trabajan con este cliente,{" "}
            {cliente.activo ? "desactivalo (botón de arriba)" : "ya está desactivado"}: deja de aparecer al cargar traslados y su historial queda para los reportes.
          </p>
        ) : (
          <details className="text-sm">
            <summary className="cursor-pointer font-bold text-error">Eliminar cliente</summary>
            <form action={eliminarCliente} className="mt-2 flex flex-wrap items-center gap-2">
              <input type="hidden" name="id" value={cliente.id} />
              <span className="font-semibold text-suave">No tiene nada cargado. Se borra con sus plantas.</span>
              <button type="submit" className="btn-chico bg-error-suave text-error">
                Sí, eliminar {cliente.nombre}
              </button>
            </form>
          </details>
        )}
      </section>
      </>
      ) : null}
    </div>
  );
}
