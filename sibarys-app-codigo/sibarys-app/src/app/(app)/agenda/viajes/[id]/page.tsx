import { notFound } from "next/navigation";
import { Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { ESTADOS, fechaLarga, horaCorta, type Viaje } from "@/lib/viajes";
import Encabezado from "@/components/ui/Encabezado";
import Etiqueta from "@/components/ui/Etiqueta";
import ViajeForm from "../ViajeForm";
import { cargarSugerencias } from "../sugerencias";
import { eliminarViaje } from "../actions";

export const dynamic = "force-dynamic";

export default async function ViajePage({ params }: { params: { id: string } }) {
  const supabase = createClient();
  const { data } = await supabase.from("agenda_viajes").select("*").eq("id", params.id).maybeSingle();
  if (!data) notFound();
  const viaje = data as Viaje;
  const [sugerencias, { data: eventos }] = await Promise.all([
    cargarSugerencias(),
    supabase
      .from("agenda_viaje_eventos")
      .select("detalle, en, perfiles:por (nombre_completo)")
      .eq("viaje_id", viaje.id)
      .order("en", { ascending: false }),
  ]);
  const fmt = new Intl.DateTimeFormat("es-PY", { timeZone: "America/Asuncion", dateStyle: "short", timeStyle: "short" });

  return (
    <div className="space-y-5">
      <Encabezado
        volver={`/agenda/viajes?fecha=${viaje.fecha}`}
        titulo={`${horaCorta(viaje.hora)} · ${viaje.empresa ?? "Viaje"}`}
        subtitulo={
          <span className="inline-flex flex-wrap items-center gap-2">
            <span>{fechaLarga(viaje.fecha)}</span>
            <Etiqueta tono={ESTADOS[viaje.estado].tono}>{ESTADOS[viaje.estado].nombre}</Etiqueta>
          </span>
        }
      />
      <ViajeForm viaje={viaje} fecha={viaje.fecha} sugerencias={sugerencias} />

      {eventos?.length ? (
        <section className="card">
          <h2 className="mb-2 font-display text-lg font-extrabold">Historial</h2>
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

      <details className="text-sm">
        <summary className="cursor-pointer font-bold text-suave">Eliminar viaje</summary>
        <form action={eliminarViaje} className="mt-2 flex flex-wrap items-center gap-2">
          <input type="hidden" name="id" value={viaje.id} />
          <input type="hidden" name="fecha" value={viaje.fecha} />
          <span className="font-semibold text-suave">Si el viaje no se hizo, mejor marcalo como Cancelado.</span>
          <button type="submit" className="btn-chico bg-error-suave text-error">
            <Trash2 size={16} /> Sí, eliminar
          </button>
        </form>
      </details>
    </div>
  );
}
