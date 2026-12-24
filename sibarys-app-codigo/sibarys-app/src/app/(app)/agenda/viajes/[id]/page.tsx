import { notFound } from "next/navigation";
import Link from "next/link";
import { Ticket, Trash2 } from "lucide-react";
import { numeroVoucher } from "@/lib/voucher";
import { createClient } from "@/lib/supabase/server";
import { ESTADOS, fechaLarga, horaCorta, type Viaje } from "@/lib/viajes";
import Encabezado from "@/components/ui/Encabezado";
import Etiqueta from "@/components/ui/Etiqueta";
import ViajeForm from "../ViajeForm";
import { cargarDatosForm } from "../sugerencias";
import { eliminarViaje } from "../actions";
import { perfilActual, tienePermiso } from "@/lib/permisos";

export const dynamic = "force-dynamic";

export default async function ViajePage({ params }: { params: { id: string } }) {
  const supabase = createClient();
  const puedeAnular = tienePermiso(await perfilActual(supabase), "puede_anular_traslados");
  const { data } = await supabase.from("agenda_viajes").select("*").eq("id", params.id).maybeSingle();
  if (!data) notFound();
  const viaje = data as Viaje;
  const [datos, { data: eventos }, { data: vp }, { data: autor }] = await Promise.all([
    cargarDatosForm(),
    supabase
      .from("agenda_viaje_eventos")
      .select("detalle, en, perfiles:por (nombre_completo)")
      .eq("viaje_id", viaje.id)
      .order("en", { ascending: false }),
    supabase.from("agenda_viaje_pasajeros").select("pasajero_id, orden").eq("viaje_id", viaje.id).order("orden"),
    viaje.creado_por ? supabase.from("perfiles").select("nombre_completo").eq("id", viaje.creado_por).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const fmt = new Intl.DateTimeFormat("es-PY", { timeZone: "America/Asuncion", dateStyle: "short", timeStyle: "short" });

  return (
    <div className="space-y-5">
      <Encabezado
        volver={`/agenda/viajes?fecha=${viaje.fecha}`}
        titulo={`${horaCorta(viaje.hora)} · ${viaje.empresa ?? "Traslado"}`}
        subtitulo={
          <span className="inline-flex flex-wrap items-center gap-2">
            <span>{fechaLarga(viaje.fecha)}</span>
            <Etiqueta tono={ESTADOS[viaje.estado].tono}>{ESTADOS[viaje.estado].nombre}</Etiqueta>
          </span>
        }
      />
      <p className="px-1 text-sm font-semibold text-suave">
        Cargado por <b className="text-tinta">{(autor as { nombre_completo?: string } | null)?.nombre_completo ?? "la planilla (importado)"}</b>
        {viaje.creado_en ? ` el ${fmt.format(new Date(viaje.creado_en))}` : ""}
      </p>
      <Link href={`/imprimir/voucher/${viaje.id}`} className="btn-ghost w-full sm:w-auto">
        <Ticket size={18} /> Voucher {numeroVoucher(viaje as Viaje & { voucher_nro?: number | null })}
      </Link>
      <ViajeForm viaje={viaje} fecha={viaje.fecha} datos={datos} paxIniciales={(vp || []).map((x) => x.pasajero_id)} />

      {eventos?.length ? (
        <section className="card">
          <h2 className="mb-2 font-display text-lg font-extrabold">Historial de cambios</h2>
          <ul className="space-y-1.5 text-sm">
            {eventos.map((e, i) => {
              const quien = (e.perfiles as unknown as { nombre_completo: string | null } | null)?.nombre_completo;
              return (
                <li key={i} className="flex flex-wrap gap-x-2">
                  <span className="font-bold text-suave">{fmt.format(new Date(e.en))}</span>
                  <span>{e.detalle}</span>
                  {quien ? <span className="text-tenue">· {quien}</span> : null}
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {puedeAnular ? (
      <details className="text-sm">
        <summary className="cursor-pointer font-bold text-suave">Eliminar traslado</summary>
        <form action={eliminarViaje} className="mt-2 flex flex-wrap items-center gap-2">
          <input type="hidden" name="id" value={viaje.id} />
          <input type="hidden" name="fecha" value={viaje.fecha} />
          <span className="font-semibold text-suave">Si el traslado no se hizo, mejor marcalo como Cancelado en la agenda.</span>
          <button type="submit" className="btn-chico bg-error-suave text-error">
            <Trash2 size={16} /> Sí, eliminar
          </button>
        </form>
      </details>
      ) : null}
    </div>
  );
}
