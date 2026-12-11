import { CircleDollarSign, Database } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { CATEGORIAS, agruparRutas, formatoPrecio, type Tarifa } from "@/lib/tarifas";
import Encabezado from "@/components/ui/Encabezado";
import Vacio from "@/components/ui/Vacio";
import Aviso from "@/components/ui/Aviso";
import AgendaNav from "../AgendaNav";
import ElegirCliente from "./ElegirCliente";
import RutaForm from "./RutaForm";
import Link from "next/link";
import { FileUp } from "lucide-react";
import { eliminarRuta } from "./actions";

export const dynamic = "force-dynamic";

export default async function TarifasPage({ searchParams }: { searchParams: { cliente?: string; q?: string } }) {
  const supabase = createClient();
  const { data: cs } = await supabase.from("agenda_clientes").select("id, nombre").eq("activo", true).order("nombre");
  const clientes = cs || [];
  const cliente = clientes.find((c) => c.id === searchParams.cliente) ?? null;
  let q = supabase.from("agenda_tarifas").select("*").eq("activo", true).order("destino");
  q = cliente ? q.eq("cliente_id", cliente.id) : q.is("cliente_id", null);
  const { data, error } = await q;
  const buscar = (searchParams.q ?? "").toLowerCase();
  const rutas = agruparRutas((data || []) as Tarifa[]).filter(
    (r) => !buscar || `${r.origen ?? ""} ${r.destino}`.toLowerCase().includes(buscar)
  );
  const usadas = CATEGORIAS.filter((c) => rutas.some((r) => r.precios[c.valor] !== undefined));
  const cols = usadas.length ? usadas : CATEGORIAS.slice(0, 3);

  return (
    <div className="space-y-5">
      <Encabezado titulo="Tarifario" subtitulo="Agenda · precios por recorrido y tipo de vehículo">
        <ElegirCliente clientes={clientes} actual={cliente?.id ?? ""} />
      </Encabezado>
      <AgendaNav />

      {error ? (
        <Aviso tono="alerta" icono={<Database size={20} />} titulo="Falta preparar la base de datos">
          Hay que correr <b>migracion_agenda_02_viajes.sql</b> en Supabase.
        </Aviso>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <RutaForm clienteId={cliente?.id ?? null} />
        <Link href="/agenda/importar" className="btn-ghost">
          <FileUp size={19} /> Importar planilla
        </Link>
      </div>

      <form action="/agenda/tarifas" className="flex gap-2">
        {cliente ? <input type="hidden" name="cliente" value={cliente.id} /> : null}
        <input name="q" defaultValue={searchParams.q ?? ""} placeholder="Buscar destino…" className="field max-w-md" />
      </form>

      {rutas.length === 0 ? (
        !error ? (
          <Vacio
            icono={<CircleDollarSign size={26} />}
            titulo={`Sin tarifas ${cliente ? `para ${cliente.nombre}` : "generales"}`}
          />
        ) : null
      ) : (
        <div className="overflow-x-auto rounded-tarjeta bg-white shadow-suave">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="border-b border-linea text-xs font-extrabold uppercase tracking-wide text-suave">
              <tr>
                <th className="px-3 py-3">Origen</th>
                <th className="px-3 py-3">Destino / servicio</th>
                {cols.map((c) => (
                  <th key={c.valor} className="px-3 py-3 text-right">
                    {c.nombre}
                    <span className="block text-[10px] font-bold normal-case text-tenue">{c.pax}</span>
                  </th>
                ))}
                <th className="px-3 py-3" />
              </tr>
            </thead>
            <tbody>
              {rutas.map((r) => (
                <tr key={`${r.origen}|${r.destino}|${r.moneda}`} className="border-b border-linea/70 align-top last:border-0">
                  <td className="px-3 py-2.5 text-suave">{r.origen ?? "—"}</td>
                  <td className="px-3 py-2.5 font-bold">
                    {r.destino}
                    {r.notas ? <span className="block text-xs font-semibold text-suave">{r.notas}</span> : null}
                  </td>
                  {cols.map((c) => (
                    <td key={c.valor} className="whitespace-nowrap px-3 py-2.5 text-right font-extrabold">
                      {formatoPrecio(r.precios[c.valor], r.moneda)}
                    </td>
                  ))}
                  <td className="whitespace-nowrap px-3 py-2.5 text-right">
                    <span className="inline-flex gap-1">
                      <RutaForm clienteId={cliente?.id ?? null} ruta={r} />
                      <form action={eliminarRuta}>
                        {cliente ? <input type="hidden" name="cliente_id" value={cliente.id} /> : null}
                        <input type="hidden" name="origen" value={r.origen ?? ""} />
                        <input type="hidden" name="destino" value={r.destino} />
                        <input type="hidden" name="moneda" value={r.moneda} />
                        <button type="submit" className="btn-chico bg-neutro-suave text-suave" title="Quitar">
                          Quitar
                        </button>
                      </form>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
