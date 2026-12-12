import { esFecha, hoyPy } from "@/lib/viajes";
import Encabezado from "@/components/ui/Encabezado";
import ViajeForm from "../ViajeForm";
import { cargarDatosForm } from "../sugerencias";

export const dynamic = "force-dynamic";

export default async function NuevoViajePage({
  searchParams,
}: {
  searchParams: { fecha?: string; cliente?: string; ok?: string };
}) {
  const fecha = esFecha(searchParams.fecha) ? searchParams.fecha : hoyPy();
  const datos = await cargarDatosForm();
  return (
    <div className="space-y-5">
      <Encabezado volver={`/agenda/viajes?fecha=${fecha}`} titulo="Nuevo traslado" subtitulo="Agenda · traslados" />
      {searchParams.ok ? (
        <p className="rounded-xl bg-ok-suave px-3 py-2 text-sm font-semibold text-ok">Traslado guardado. Cargá el siguiente.</p>
      ) : null}
      <ViajeForm key={`${fecha}-${searchParams.ok ?? ""}-${Date.now()}`} fecha={fecha} clienteInicial={searchParams.cliente} datos={datos} />
    </div>
  );
}
