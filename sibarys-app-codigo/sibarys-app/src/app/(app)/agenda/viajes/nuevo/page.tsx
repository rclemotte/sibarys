import { esFecha, hoyPy } from "@/lib/viajes";
import Encabezado from "@/components/ui/Encabezado";
import ViajeForm from "../ViajeForm";
import { cargarSugerencias } from "../sugerencias";

export const dynamic = "force-dynamic";

export default async function NuevoViajePage({
  searchParams,
}: {
  searchParams: { fecha?: string; empresa?: string; ok?: string };
}) {
  const fecha = esFecha(searchParams.fecha) ? searchParams.fecha : hoyPy();
  const sugerencias = await cargarSugerencias();
  return (
    <div className="space-y-5">
      <Encabezado volver={`/agenda/viajes?fecha=${fecha}`} titulo="Nuevo viaje" subtitulo="Agenda · viajes" />
      {searchParams.ok ? (
        <p className="rounded-xl bg-ok-suave px-3 py-2 text-sm font-semibold text-ok">Viaje guardado. Cargá el siguiente.</p>
      ) : null}
      <ViajeForm key={`${fecha}-${searchParams.ok ?? ""}-${Date.now()}`} fecha={fecha} empresaInicial={searchParams.empresa} sugerencias={sugerencias} />
    </div>
  );
}
