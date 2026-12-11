import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { TIPOS_CLIENTE, paradasDelCliente, type ClienteAgenda, type PasajeroAgenda, type SedeAgenda } from "@/lib/agenda";
import Encabezado from "@/components/ui/Encabezado";
import PasajeroForm from "../PasajeroForm";

export const dynamic = "force-dynamic";

export default async function EditarPasajeroPage({ params }: { params: { id: string } }) {
  const supabase = createClient();
  const { data } = await supabase.from("agenda_pasajeros").select("*").eq("id", params.id).maybeSingle();
  if (!data) notFound();
  const pasajero = data as PasajeroAgenda;
  const [{ data: c }, { data: s }, paradas] = await Promise.all([
    supabase.from("agenda_clientes").select("*").eq("id", pasajero.cliente_id).single(),
    supabase.from("agenda_sedes").select("*").eq("cliente_id", pasajero.cliente_id).order("nombre"),
    paradasDelCliente(supabase, pasajero.cliente_id),
  ]);
  const cliente = c as ClienteAgenda;
  return (
    <div className="space-y-5">
      <Encabezado
        volver={`/agenda/pasajeros?cliente=${cliente.id}`}
        titulo={pasajero.nombre}
        subtitulo={`${cliente.nombre} · ${TIPOS_CLIENTE[cliente.tipo].nombre}`}
      />
      <PasajeroForm clienteId={cliente.id} tipo={cliente.tipo} sedes={(s || []) as SedeAgenda[]} pasajero={pasajero} paradas={paradas} />
    </div>
  );
}
