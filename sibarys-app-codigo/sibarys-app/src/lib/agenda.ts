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
  /** Tipo creado por la oficina (si tiene); el comportamiento sale de `tipo`. */
  categoria_id?: string | null;
};

/** Tipo de cliente creado por la oficina: un nombre que "funciona como" un tipo base. */
export type TipoExtra = {
  id: string;
  nombre: string;
  descripcion: string | null;
  base: TipoCliente;
  activo: boolean;
  /** Uno de los 5 de siempre (ya pasado a editable). */
  sistema?: boolean;
};

/** Cómo funciona cada tipo base (lo que se elige en "Funciona como"). */
export const COMO_FUNCIONA: Record<TipoCliente, string> = {
  industrial: "Por planta: tramos, paradas y turnos",
  tripulacion: "A domicilio: se busca en la casa del pasajero",
  diplomacia: "A disposición: donde digan, a donde quieran",
  hotel: "Desde el hotel: a donde quieran",
  variable: "Ocasional: donde digan, a donde quieran",
};

/** ¿Ya están los 5 de siempre como tipos editables? (SQL 10) */
export const tiposEditables = (extras: TipoExtra[]) => extras.some((e) => e.sistema);

/** Opción de tipo para elegir: los base ("industrial") y los creados ("c:<id>"). */
export type OpcionTipo = { valor: string; nombre: string; descripcion: string; base: TipoCliente };

export function opcionesTipo(extras: TipoExtra[]): OpcionTipo[] {
  return [
    ...(tiposEditables(extras) ? [] : LISTA_TIPOS).map((t) => ({ valor: t.valor as string, nombre: t.nombre, descripcion: t.descripcion, base: t.valor })),
    ...extras
      .filter((e) => e.activo !== false)
      .map((e) => ({
        valor: `c:${e.id}`,
        nombre: e.nombre,
        descripcion: e.descripcion || COMO_FUNCIONA[e.base],
        base: e.base,
      })),
  ];
}

/** Lee el valor elegido ("industrial" o "c:<id>") → tipo base + tipo creado. */
export function leerTipo(valor: string, extras: TipoExtra[]): { tipo: TipoCliente; categoria_id: string | null } | null {
  if (valor.startsWith("c:")) {
    const e = extras.find((x) => x.id === valor.slice(2));
    return e ? { tipo: e.base, categoria_id: e.id } : null;
  }
  return esTipoCliente(valor) ? { tipo: valor, categoria_id: null } : null;
}

/** Nombre del tipo para mostrar (el creado, si tiene; si no, el base). */
export function nombreTipo(c: { tipo: string; categoria_id?: string | null }, extras: TipoExtra[]): string {
  const e = c.categoria_id ? extras.find((x) => x.id === c.categoria_id) : null;
  return e?.nombre ?? TIPOS_CLIENTE[c.tipo as TipoCliente]?.nombre ?? c.tipo;
}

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
