import Link from "next/link";
import { Building2, Database } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { TIPOS_CLIENTE, paradasDelCliente, type ClienteAgenda, type PasajeroAgenda, type SedeAgenda } from "@/lib/agenda";
import Encabezado from "@/components/ui/Encabezado";
import Aviso from "@/components/ui/Aviso";
import Vacio from "@/components/ui/Vacio";
import AgendaNav from "../AgendaNav";
import SelectorCliente from "./SelectorCliente";
import PasajeroForm from "./PasajeroForm";
import ImportarPasajeros from "./ImportarPasajeros";
import ListaPasajeros from "./ListaPasajeros";
import { perfilActual, tienePermiso } from "@/lib/permisos";

export const dynamic = "force-dynamic";

export default async function PasajerosPage({ searchParams }: { searchParams: { cliente?: string } }) {
  const supabase = createClient();
  const puedeClientes = tienePermiso(await perfilActual(supabase), "puede_gestionar_clientes");
  const { data, error } = await supabase.from("agenda_clientes").select("*").eq("activo", true).order("nombre");
  const clientes = (data || []) as ClienteAgenda[];
  const cliente = clientes.find((c) => c.id === searchParams.cliente) ?? (clientes.length === 1 ? clientes[0] : undefined);

  let sedes: SedeAgenda[] = [];
  let pasajeros: PasajeroAgenda[] = [];
  let paradas: Awaited<ReturnType<typeof paradasDelCliente>> = [];
  if (cliente) {
    const [s, p, pr] = await Promise.all([
      supabase.from("agenda_sedes").select("*").eq("cliente_id", cliente.id).order("nombre"),
      supabase.from("agenda_pasajeros").select("*").eq("cliente_id", cliente.id).order("nombre"),
      cliente.tipo === "industrial" ? paradasDelCliente(supabase, cliente.id) : Promise.resolve([]),
    ]);
    paradas = pr;
    sedes = (s.data || []) as SedeAgenda[];
    pasajeros = (p.data || []) as PasajeroAgenda[];
  }
  const t = cliente ? TIPOS_CLIENTE[cliente.tipo] : null;
  const activos = pasajeros.filter((p) => p.activo).length;

  return (
    <div className="space-y-5">
      <Encabezado volver={cliente ? `/agenda/clientes/${cliente.id}` : "/agenda/clientes"} titulo="Pasajeros" subtitulo={cliente ? `${cliente.nombre} · ${t?.nombre}` : "Agenda · pasajeros por cliente"}>
        {clientes.length > 0 ? (
          <SelectorCliente clientes={clientes.map((c) => ({ id: c.id, nombre: c.nombre }))} actual={cliente?.id ?? ""} />
        ) : null}
      </Encabezado>
      <AgendaNav />

      {error ? (
        <Aviso tono="alerta" icono={<Database size={20} />} titulo="Falta preparar la base de datos">
          Hay que correr <b>migracion_agenda_01_clientes.sql</b> en Supabase.
        </Aviso>
      ) : clientes.length === 0 ? (
        <Vacio
          icono={<Building2 size={26} />}
          titulo="Primero cargá un cliente"
          texto="Los pasajeros se cargan dentro de cada cliente."
          accion={
            puedeClientes ? (
              <Link href="/agenda/clientes?nuevo=1" className="btn-primary">
                Nuevo cliente
              </Link>
            ) : undefined
          }
        />
      ) : !cliente ? (
        <div className="card text-center text-sm font-semibold text-suave">Elegí un cliente arriba para ver sus pasajeros.</div>
      ) : (
        <>
          <p className="px-1 text-sm font-semibold text-suave">{t?.descripcion}</p>
          <section className="space-y-2">
            <h2 className="px-1 font-display text-lg font-extrabold">
              Pasajeros <span className="text-tenue">· {activos} activos</span>
            </h2>
            <ListaPasajeros
              pasajeros={pasajeros}
              sedes={Object.fromEntries(sedes.map((s) => [s.id, s.nombre]))}
              tipo={cliente.tipo}
            />
          </section>
          <div className="grid gap-5 lg:grid-cols-2">
            <section className="space-y-2">
              <h2 className="px-1 font-display text-lg font-extrabold">Agregar pasajero</h2>
              <PasajeroForm clienteId={cliente.id} tipo={cliente.tipo} sedes={sedes} paradas={paradas} />
            </section>
            <section className="space-y-2">
              <h2 className="px-1 font-display text-lg font-extrabold">Carga masiva</h2>
              <ImportarPasajeros clienteId={cliente.id} clienteNombre={cliente.nombre} tipo={cliente.tipo} />
            </section>
          </div>
        </>
      )}
    </div>
  );
}
