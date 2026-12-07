import { redirect } from "next/navigation";

// La vista de viajes llega con la entrega "Agenda de viajes"; mientras tanto, Clientes.
export default function AgendaPage() {
  redirect("/agenda/clientes");
}
