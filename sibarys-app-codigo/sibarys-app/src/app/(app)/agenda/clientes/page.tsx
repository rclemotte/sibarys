import Link from "next/link";
import { Building2, ChevronRight, Database, Plus } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { nombreTipo, opcionesTipo, TIPOS_CLIENTE, type ClienteAgenda } from "@/lib/agenda";
import Encabezado from "@/components/ui/Encabezado";
import Etiqueta from "@/components/ui/Etiqueta";
import Vacio from "@/components/ui/Vacio";
import Aviso from "@/components/ui/Aviso";
import AgendaNav from "../AgendaNav";
import ClienteForm from "./ClienteForm";
import BuscarLista from "@/components/BuscarLista";
import { cargarTiposExtra } from "@/lib/tiposCliente";
import { perfilActual, tienePermiso } from "@/lib/permisos";

export const dynamic = "force-dynamic";

export default async function ClientesPage({ searchParams }: { searchParams: { nuevo?: string } }) {
  const supabase = createClient();
  const extras = await cargarTiposExtra(supabase);
  const puedeClientes = tienePermiso(await perfilActual(supabase), "puede_gestionar_clientes");
  const [{ data, error }, { data: sedes }, { data: pasajeros }] = await Promise.all([
    supabase.from("agenda_clientes").select("*").order("activo", { ascending: false }).order("nombre"),
    supabase.from("agenda_sedes").select("cliente_id").eq("activo", true),
    supabase.from("agenda_pasajeros").select("cliente_id").eq("activo", true),
  ]);
  const clientes = (data || []) as ClienteAgenda[];
  const contar = (rows: { cliente_id: string }[] | null) => {
    const m = new Map<string, number>();
    for (const r of rows || []) m.set(r.cliente_id, (m.get(r.cliente_id) ?? 0) + 1);
    return m;
  };
  const nSedes = contar(sedes);
  const nPasajeros = contar(pasajeros);
  const mostrarForm = searchParams.nuevo === "1" || (!error && clientes.length === 0);

  return (
    <div className="space-y-5">
      <Encabezado titulo="Clientes" subtitulo="Agenda · clientes, plantas y hoteles" />
      <AgendaNav />

      {error ? (
        <Aviso tono="alerta" icono={<Database size={20} />} titulo="Falta preparar la base de datos">
          Hay que correr <b>migracion_agenda_01_clientes.sql</b> en Supabase para empezar a cargar clientes.
        </Aviso>
      ) : null}

      {!puedeClientes ? (
        <p className="px-1 text-sm font-semibold text-suave">
          Los clientes nuevos los carga el súper admin. Si falta uno, pedíselo.
        </p>
      ) : mostrarForm ? (
        <section>
          <h2 className="mb-2 px-1 font-display text-lg font-extrabold">Nuevo cliente</h2>
          <ClienteForm tipos={opcionesTipo(extras)} />
        </section>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Link href="/agenda/clientes?nuevo=1" className="btn-primary w-full sm:w-auto">
            <Plus size={20} strokeWidth={2.6} /> Nuevo cliente
          </Link>
          <Link href="/agenda/clientes/tipos" className="btn-ghost w-full sm:w-auto">
            Tipos de cliente
          </Link>
        </div>
      )}

      {clientes.length > 0 ? (
        <section>
          <h2 className="mb-1 px-1 font-display text-lg font-extrabold">
            Clientes cargados <span className="text-tenue">· {clientes.length}</span>
          </h2>
          <BuscarLista total={clientes.length} placeholder="Buscar cliente…" className="mb-2" />
          <ul className="grid gap-3 lg:grid-cols-2">
            {clientes.map((c) => {
              const t = TIPOS_CLIENTE[c.tipo];
              return (
                <li key={c.id} data-buscar={`${c.nombre} ${nombreTipo(c, extras)} ${c.razon_social ?? ""} ${c.ruc ?? ""}`}>
                  <Link
                    href={`/agenda/clientes/${c.id}`}
                    className={`card flex items-center gap-3 transition hover:shadow-flotante ${c.activo ? "" : "opacity-60"}`}
                  >
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-brand-suave text-brand">
                      <Building2 size={22} strokeWidth={2.4} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="truncate font-display text-lg font-extrabold">{c.nombre}</span>
                        <Etiqueta tono="marca">{nombreTipo(c, extras)}</Etiqueta>
                        {!c.activo ? <Etiqueta>Inactivo</Etiqueta> : null}
                      </span>
                      <span className="block text-sm font-semibold text-suave">
                        {t?.pideSede ? (
                          <>
                            {nSedes.get(c.id) ?? 0} {(nSedes.get(c.id) ?? 0) === 1 ? t.sede.toLowerCase() : t.sedes.toLowerCase()} ·{" "}
                          </>
                        ) : null}
                        {nPasajeros.get(c.id) ?? 0} pasajeros
                      </span>
                    </span>
                    <ChevronRight size={20} strokeWidth={2.4} className="text-tenue" />
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ) : !error && !mostrarForm ? (
        <Vacio icono={<Building2 size={26} />} titulo="Todavía no hay clientes" />
      ) : null}
    </div>
  );
}
