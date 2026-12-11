// Menú de la app organizado por módulo.
//
// Para liberar un módulo: cambiar su `estado` a "activo".
// Mientras esté en "proximamente", la administración lo ve deshabilitado
// (con la etiqueta "Próximamente") y los choferes no lo ven.

import {
  BarChart3,
  Building2,
  CalendarDays,
  CircleDollarSign,
  ClipboardList,
  Factory,
  FileText,
  FileUp,
  Flag,
  Fuel,
  Gauge,
  List,
  MapPin,
  Route,
  Scale,
  Settings,
  Sheet,
  Tag,
  Truck,
  UserRound,
  Users,
  Wrench,
  type LucideIcon,
} from "lucide-react";

export type EstadoModulo = "activo" | "proximamente";

export type ItemMenu = {
  href: string;
  label: string;
  icono: LucideIcon;
  /** Texto corto para la pantalla "Más" del celular. */
  texto?: string;
  /** Sub-ítems (solo en la barra lateral de la computadora). */
  hijos?: { href: string; label: string; icono: LucideIcon }[];
  /** Si es una sección de administración, su href figura en ADMIN_TABS y se filtra por permiso. */
  admin?: boolean;
  /** Pantalla todavía no entregada: se muestra deshabilitada. */
  pronto?: boolean;
};

export type GrupoMenu = {
  clave: "agenda" | "combustible" | "taller" | "flota";
  nombre: string;
  icono: LucideIcon;
  estado: EstadoModulo;
  items: ItemMenu[];
};

export const REPORTES_COMBUSTIBLE = [
  { href: "/reportes", label: "Análisis", icono: BarChart3 },
  { href: "/reportes/detalle", label: "Detalle de cargas", icono: FileText },
  { href: "/reportes/planilla", label: "Planilla de combustible", icono: Sheet },
  { href: "/reportes/precios", label: "Control de precios", icono: Scale },
  { href: "/reportes/km-alquilados", label: "Km alquilados", icono: Gauge },
  { href: "/reportes/listados", label: "Listados", icono: List },
];

export const GRUPOS_MENU: GrupoMenu[] = [
  {
    clave: "agenda",
    nombre: "Agenda",
    icono: CalendarDays,
    estado: "activo",
    items: [
      { href: "/agenda/viajes", label: "Viajes", icono: CalendarDays },
      { href: "/agenda/clientes", label: "Clientes y plantas", icono: Factory },
      { href: "/agenda/pasajeros", label: "Pasajeros", icono: UserRound },
      { href: "/agenda/tarifas", label: "Tarifario", icono: CircleDollarSign },
      { href: "/agenda/importar", label: "Importar planilla", icono: FileUp },
      { href: "/agenda/tramos", label: "Tramos y horarios", icono: Route, pronto: true },
      { href: "/agenda/reportes", label: "Reportes", icono: BarChart3, pronto: true },
    ],
  },
  {
    clave: "combustible",
    nombre: "Combustible",
    icono: Fuel,
    estado: "activo",
    items: [
      { href: "/cargar", label: "Cargar combustible", icono: Fuel },
      { href: "/historial", label: "Historial", icono: ClipboardList },
      { href: "/reportes", label: "Reportes", icono: BarChart3, hijos: REPORTES_COMBUSTIBLE },
      { href: "/admin/combustibles", label: "Combustibles", icono: Fuel, texto: "Tipos de combustible", admin: true },
      { href: "/admin/emblemas", label: "Emblemas", icono: Flag, texto: "Banderas de las estaciones", admin: true },
      { href: "/admin/estaciones", label: "Estaciones", icono: MapPin, texto: "Estaciones de servicio", admin: true },
      {
        href: "/admin/tarifas",
        label: "Precios",
        icono: CircleDollarSign,
        texto: "Precios de referencia por emblema",
        admin: true,
      },
    ],
  },
  {
    clave: "taller",
    nombre: "Taller",
    icono: Wrench,
    estado: "proximamente",
    items: [],
  },
  {
    clave: "flota",
    nombre: "Flota y personal",
    icono: Truck,
    estado: "activo",
    items: [
      { href: "/admin/vehiculos", label: "Vehículos", icono: Truck, texto: "Flota, tanque, combustibles y alquiler", admin: true },
      { href: "/admin/mantenimiento", label: "Mantenimiento", icono: Wrench, texto: "Servicios por kilometraje", admin: true },
      { href: "/admin/marcas", label: "Marcas y modelos", icono: Tag, texto: "Marcas y modelos de la flota", admin: true },
      { href: "/admin/empresas", label: "Empresas", icono: Building2, texto: "Empresas de alquiler", admin: true },
      { href: "/admin/choferes", label: "Choferes y usuarios", icono: Users, texto: "Usuarios, permisos y contraseñas", admin: true },
    ],
  },
];

export const ICONO_GENERICO = Settings;

/**
 * Grupos que ve un administrador: los ítems de administración se filtran
 * por los permisos que tiene (hrefs habilitados).
 */
export function gruposParaAdmin(hrefsAdmin: string[]): GrupoMenu[] {
  const permitidos = new Set(hrefsAdmin);
  return GRUPOS_MENU.map((g) => ({
    ...g,
    items: g.items.filter((i) => !i.admin || permitidos.has(i.href)),
  })).filter((g) => g.estado === "proximamente" || g.items.length > 0);
}
