import ChipsNav from "@/components/ui/ChipsNav";

export const AGENDA_TABS = [
  { href: "/agenda/viajes", label: "Viajes" },
  { href: "/agenda/clientes", label: "Clientes" },
  { href: "/agenda/pasajeros", label: "Pasajeros" },
  { href: "/agenda/tarifas", label: "Tarifario" },
  { href: "/agenda/importar", label: "Importar planilla" },
];

/** Chips de Agenda en el celular (en la compu están en la barra lateral). */
export default function AgendaNav() {
  return <ChipsNav tabs={AGENDA_TABS} />;
}
