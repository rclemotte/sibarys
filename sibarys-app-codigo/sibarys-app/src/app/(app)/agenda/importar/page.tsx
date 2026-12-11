import { createClient } from "@/lib/supabase/server";
import Encabezado from "@/components/ui/Encabezado";
import ImportarViajes from "./ImportarViajes";
import AgendaNav from "../AgendaNav";

export const dynamic = "force-dynamic";

export default async function ImportarViajesPage() {
  const supabase = createClient();
  const [{ data: cs }, { data: al }] = await Promise.all([
    supabase.from("agenda_clientes").select("id, nombre").eq("activo", true).order("nombre"),
    supabase.from("agenda_empresa_alias").select("texto, cliente_id"),
  ]);
  return (
    <div className="space-y-5">
      <Encabezado titulo="Importar planilla" subtitulo="Agenda · clientes, viajes y tarifarios desde la planilla SIBARYS AGENDA" />
      <AgendaNav />
      <ImportarViajes clientes={cs || []} alias={al || []} />
    </div>
  );
}
