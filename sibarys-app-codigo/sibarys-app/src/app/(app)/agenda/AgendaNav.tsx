import ChipsNav from "@/components/ui/ChipsNav";

export const AGENDA_TABS = [
  { href: "/agenda/clientes", label: "Clientes" },
  { href: "/agenda/pasajeros", label: "Pasajeros" },
];

/** Chips de Agenda en el celular (en la compu están en la barra lateral). */
export default function AgendaNav() {
  return <ChipsNav tabs={AGENDA_TABS} />;
}
