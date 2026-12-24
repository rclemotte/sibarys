// Sibarys Agenda: tipos de cliente y datos compartidos.

export type TipoCliente = "industrial" | "tripulacion" | "diplomacia" | "hotel" | "variable";

export type ClienteAgenda = {
  id: string;
  nombre: string;
  tipo: TipoCliente;
  razon_social: string | null;
  ruc: string | null;
  contacto: string | null;
  telefono: string | null;
  email: string | null;
  notas: string | null;
  activo: boolean;
};

export type SedeAgenda = {
  id: string;
  cliente_id: string;
  nombre: string;
  direccion: string | null;
  ciudad: string | null;
  ubicacion: string | null;
  activo: boolean;
};

export type PasajeroAgenda = {
  id: string;
  cliente_id: string;
  sede_id: string | null;
  nombre: string;
  cedula: string | null;
  telefono: string | null;
  turno: string | null;
  direccion: string | null;
  ubicacion: string | null;
  notas: string | null;
  parada_id?: string | null;
  activo: boolean;
};

/**
 * Cada tipo de cliente define dónde se busca al pasajero y, por lo tanto,
 * qué datos se piden en su ficha.
 */
export const TIPOS_CLIENTE: Record<
  TipoCliente,
  {
    nombre: string;
    descripcion: string;
    /** Cómo se llaman sus sedes */
    sede: string;
    sedes: string;
    /** Campos de la ficha del pasajero */
    pideSede: boolean;
    pideTurno: boolean;
    pideDireccion: boolean;
  }
> = {
  industrial: {
    nombre: "Industrial",
    descripcion: "Personal de planta. Se lo busca en las paradas del tramo, según su turno.",
    sede: "Planta",
    sedes: "Plantas",
    pideSede: true,
    pideTurno: true,
    pideDireccion: false,
  },
  tripulacion: {
    nombre: "Tripulaciones",
    descripcion: "Tripulaciones aéreas y fluviales. Se las busca en su casa.",
    sede: "Base",
    sedes: "Bases",
    pideSede: false,
    pideTurno: false,
    pideDireccion: true,
  },
  diplomacia: {
    nombre: "Diplomacia y eventos",
    descripcion: "Embajadas, comitivas y eventos. Se los busca donde digan y se los lleva donde quieran.",
    sede: "Sede",
    sedes: "Sedes",
    pideSede: false,
    pideTurno: false,
    pideDireccion: false,
  },
  hotel: {
    nombre: "Hotel",
    descripcion: "Huéspedes de hotel. Se los busca en el hotel y se los lleva donde quieran.",
    sede: "Hotel",
    sedes: "Hoteles",
    pideSede: true,
    pideTurno: false,
    pideDireccion: false,
  },
  variable: {
    nombre: "Variable",
    descripcion: "Clientes ocasionales o poco frecuentes. Se los busca donde digan y se los lleva donde quieran.",
    sede: "Sede",
    sedes: "Sedes",
    pideSede: false,
    pideTurno: false,
    pideDireccion: false,
  },
};

export const LISTA_TIPOS = Object.entries(TIPOS_CLIENTE).map(([valor, t]) => ({
  valor: valor as TipoCliente,
  ...t,
}));

export function esTipoCliente(v: unknown): v is TipoCliente {
  return typeof v === "string" && v in TIPOS_CLIENTE;
}

/** Normaliza una cédula: solo dígitos y letras, sin puntos ni espacios. */
export function normalizarCedula(v: unknown): string | null {
  const s = String(v ?? "")
    .replace(/[^0-9a-zA-Z]/g, "")
    .toUpperCase();
  return s || null;
}

/** Texto limpio o null. */
export function texto(v: unknown): string | null {
  const s = String(v ?? "").trim();
  return s || null;
}

/** Link para abrir una ubicación en Google Maps (acepta link o "lat, lng" o una dirección). */
export function linkMapa(ubicacion: string | null, direccion?: string | null): string | null {
  const u = (ubicacion || "").trim();
  if (/^https?:\/\//i.test(u)) return u;
  const q = u || (direccion || "").trim();
  if (!q) return null;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
}

/** Paradas de los tramos de un cliente, para elegir la de cada pasajero. */
export async function paradasDelCliente(
  supabase: { from: (t: string) => any },
  clienteId: string
): Promise<{ id: string; nombre: string; tramo: string }[]> {
  const { data: ts, error } = await supabase.from("agenda_tramos").select("id, nombre").eq("cliente_id", clienteId).order("nombre");
  if (error || !ts?.length) return [];
  const nombres = new Map<string, string>((ts as { id: string; nombre: string }[]).map((t) => [t.id, t.nombre]));
  const { data: ps } = await supabase
    .from("agenda_tramo_paradas")
    .select("id, nombre, tramo_id, orden")
    .in("tramo_id", Array.from(nombres.keys()))
    .order("orden");
  return ((ps || []) as { id: string; nombre: string; tramo_id: string }[]).map((p) => ({
    id: p.id,
    nombre: p.nombre,
    tramo: nombres.get(p.tramo_id) ?? "",
  }));
}
