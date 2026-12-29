import ChipsNav from "@/components/ui/ChipsNav";

export const AGENDA_TABS = [
  { href: "/agenda/viajes", label: "Traslados" },
  { href: "/agenda/clientes", label: "Clientes" },
  { href: "/agenda/tipos", label: "Tipos de cliente" },
  { href: "/agenda/lugares", label: "Lugares" },
  { href: "/agenda/tarifas", label: "Tarifario" },
  { href: "/agenda/reportes", label: "Reportes" },
];

/** Chips de Agenda en el celular (en la compu están en la barra lateral). */
export default function AgendaNav() {
  return <ChipsNav tabs={AGENDA_TABS} />;
}
