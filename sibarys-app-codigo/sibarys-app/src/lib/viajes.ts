// Sibarys Agenda: viajes, estados y lectura de la planilla "SIBARYS AGENDA".

import type { Tono } from "@/components/ui/Etiqueta";

export type EstadoViaje = "pendiente" | "asignado" | "en_curso" | "finalizado" | "cancelado";

export type Viaje = {
  id: string;
  fecha: string; // yyyy-mm-dd
  hora: string | null; // hh:mm:ss
  cliente_id: string | null;
  empresa: string | null;
  chofer_id: string | null;
  conductor: string | null;
  vehiculo_id: string | null;
  movil: string | null;
  pasajeros: string | null;
  desde: string | null;
  hasta: string | null;
  espera: string | null;
  notas: string | null;
  estado: EstadoViaje;
};

export const ESTADOS: Record<EstadoViaje, { nombre: string; tono: Tono }> = {
  pendiente: { nombre: "Sin asignar", tono: "alerta" },
  asignado: { nombre: "Asignado", tono: "marca" },
  en_curso: { nombre: "En curso", tono: "oro" },
  finalizado: { nombre: "Finalizado", tono: "ok" },
  cancelado: { nombre: "Cancelado", tono: "neutro" },
};

export const LISTA_ESTADOS = Object.entries(ESTADOS).map(([valor, e]) => ({ valor: valor as EstadoViaje, ...e }));

export function esEstado(v: unknown): v is EstadoViaje {
  return typeof v === "string" && v in ESTADOS;
}

/** Lugares que se repiten en la planilla, para sugerir al escribir. */
export const LUGARES_FRECUENTES = ["DOMICILIO", "AEROPUERTO", "BASE"];

/** Texto en mayúsculas, sin tildes ni espacios de más (para comparar nombres). */
export function normalizar(v: unknown): string {
  return String(v ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9Ñ ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** "6:10", "06.10", "6:10:00", "10;15" -> "06:10". Null si no es una hora. */
export function leerHora(v: unknown): string | null {
  if (v instanceof Date && !isNaN(v.getTime())) {
    return `${String(v.getHours()).padStart(2, "0")}:${String(v.getMinutes()).padStart(2, "0")}`;
  }
  if (typeof v === "number" && v >= 0 && v < 1) {
    const min = Math.round(v * 24 * 60);
    return `${String(Math.floor(min / 60) % 24).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
  }
  const m = String(v ?? "").trim().match(/^(\d{1,2})\s*[:.;h]\s*(\d{2})/i);
  if (!m) return null;
  const h = Number(m[1]);
  const mi = Number(m[2]);
  if (h > 23 || mi > 59) return null;
  return `${String(h).padStart(2, "0")}:${String(mi).padStart(2, "0")}`;
}

/** "hh:mm:ss" -> "hh:mm" */
export function horaCorta(h: string | null): string {
  return h ? h.slice(0, 5) : "—";
}

const MESES: Record<string, number> = {
  enero: 1, febrero: 2, marzo: 3, abril: 4, mayo: 5, junio: 6, julio: 7, agosto: 8,
  septiembre: 9, setiembre: 9, octubre: 10, noviembre: 11, diciembre: 12,
};

function iso(a: number, m: number, d: number): string | null {
  if (!a || !m || !d || m > 12 || d > 31) return null;
  return `${a}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/** Fecha de la fila de título del día: Date, número de Excel o "jueves, 1 de enero de 2026". */
export function leerFechaDia(v: unknown): string | null {
  if (v instanceof Date && !isNaN(v.getTime())) return iso(v.getFullYear(), v.getMonth() + 1, v.getDate());
  if (typeof v === "number" && v > 40000 && v < 60000) {
    const d = new Date(Math.round((v - 25569) * 86400000));
    return iso(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
  }
  const s = String(v ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
  const m = s.match(/(\d{1,2})\s*de\s*([a-z]+)\s*de\s*(\d{4})/);
  if (m && MESES[m[2]]) return iso(Number(m[3]), MESES[m[2]], Number(m[1]));
  const n = s.match(/^\s*(?:[a-z]+,?\s+)?(\d{1,2})\/(\d{1,2})\/(\d{4})\s*$/);
  if (n) return iso(Number(n[3]), Number(n[2]), Number(n[1]));
  return null;
}

/* ------------------------- Lectura de la planilla ------------------------- */

export type FilaPlanilla = {
  fecha: string;
  hora: string | null;
  horaTexto: string | null; // lo que decía si no era una hora (ej. "A CONFIRMAR")
  empresa: string | null;
  conductor: string | null;
  movil: string | null;
  pasajeros: string | null;
  desde: string | null;
  hasta: string | null;
  espera: string | null;
  notas: string | null;
};

const COLUMNAS: Record<string, keyof FilaPlanilla> = {
  HORA: "hora",
  EMPRESA: "empresa",
  CONDUCTOR: "conductor",
  MOVIL: "movil",
  PASAJERO: "pasajeros",
  PASAJEROS: "pasajeros",
  DESDE: "desde",
  HASTA: "hasta",
  ESPERA: "espera",
  "OTROS DATOS": "notas",
};

function txt(v: unknown): string | null {
  if (v instanceof Date) return null;
  const s = String(v ?? "").replace(/\s+/g, " ").trim();
  return s || null;
}

/**
 * Lee la hoja de la agenda: filas de título con la fecha del día, la fila de
 * encabezados (HORA, EMPRESA, ...) y debajo los viajes de ese día.
 */
export function leerPlanilla(filas: unknown[][]): { viajes: FilaPlanilla[]; dias: number; descartadas: number } {
  let fecha: string | null = null;
  let cols: Partial<Record<keyof FilaPlanilla, number>> | null = null;
  const viajes: FilaPlanilla[] = [];
  let dias = 0;
  let descartadas = 0;

  for (const fila of filas) {
    const celdas = fila || [];
    const llenas = celdas.map((c, i) => [i, c] as const).filter(([, c]) => txt(c) !== null || c instanceof Date || typeof c === "number");
    if (llenas.length === 0) continue;

    // Encabezados
    const nombres = celdas.map((c) => normalizar(c));
    if (nombres.includes("HORA") && nombres.includes("EMPRESA")) {
      cols = {};
      nombres.forEach((n, i) => {
        const k = COLUMNAS[n];
        if (k && cols![k] === undefined) cols![k] = i;
      });
      continue;
    }

    // Título del día (una o dos celdas con la fecha)
    if (llenas.length <= 2) {
      const f = llenas.map(([, c]) => leerFechaDia(c)).find(Boolean);
      if (f) {
        fecha = f;
        dias++;
        continue;
      }
    }

    if (!fecha || !cols) {
      descartadas++;
      continue;
    }
    const get = (k: keyof FilaPlanilla) => (cols![k] === undefined ? undefined : celdas[cols![k]!]);
    const horaCruda = get("hora");
    const hora = leerHora(horaCruda);
    const v: FilaPlanilla = {
      fecha,
      hora,
      horaTexto: hora ? null : txt(horaCruda),
      empresa: txt(get("empresa")),
      conductor: txt(get("conductor")),
      movil: txt(get("movil")),
      pasajeros: txt(get("pasajeros")),
      desde: txt(get("desde")),
      hasta: txt(get("hasta")),
      espera: txt(get("espera")),
      notas: txt(get("notas")),
    };
    if (!v.empresa && !v.pasajeros && !v.desde && !v.hasta) {
      descartadas++;
      continue;
    }
    viajes.push(v);
  }
  return { viajes, dias, descartadas };
}

/** Clave para no importar dos veces la misma fila. */
export function claveImport(v: FilaPlanilla): string {
  return [v.fecha, v.hora ?? v.horaTexto ?? "", v.empresa, v.pasajeros, v.desde, v.hasta]
    .map((x) => normalizar(x))
    .join("|");
}

/* ------------------------ Reconocer chofer y móvil ------------------------ */

export type ChoferRef = { id: string; nombre: string };
export type VehiculoRef = { id: string; nombre: string; patente: string; modelo?: string | null };

/** Busca el chofer por nombre: exacto, o el único cuyo nombre contiene todas las palabras escritas. */
export function buscarChofer(texto: string | null, choferes: ChoferRef[]): string | null {
  const t = normalizar(texto);
  if (!t) return null;
  const exacto = choferes.filter((c) => normalizar(c.nombre) === t);
  if (exacto.length === 1) return exacto[0].id;
  const palabras = t.split(" ").filter((p) => p.length > 1);
  if (palabras.length < 2) return null;
  const cand = choferes.filter((c) => {
    const n = normalizar(c.nombre).split(" ");
    return palabras.every((p) => n.includes(p));
  });
  return cand.length === 1 ? cand[0].id : null;
}

/** Busca el móvil: por nombre exacto ("CRETA 958"), o por los números finales de la patente + modelo. */
export function buscarVehiculo(texto: string | null, vehiculos: VehiculoRef[]): string | null {
  const t = normalizar(texto);
  if (!t) return null;
  const exacto = vehiculos.filter((v) => normalizar(v.nombre) === t || normalizar(v.patente) === t);
  if (exacto.length === 1) return exacto[0].id;
  const num = t.match(/(\d{3,})\s*$/)?.[1];
  if (!num) return null;
  const porNumero = vehiculos.filter((v) => normalizar(v.patente).replace(/\D/g, "").endsWith(num) || normalizar(v.nombre).endsWith(num));
  if (porNumero.length === 1) return porNumero[0].id;
  const palabra = t.replace(/\d+\s*$/, "").trim().split(" ")[0];
  if (!palabra) return null;
  const conModelo = porNumero.filter((v) => normalizar(`${v.nombre} ${v.modelo ?? ""}`).includes(palabra));
  return conModelo.length === 1 ? conModelo[0].id : null;
}

/** Fecha de hoy en Paraguay (yyyy-mm-dd). */
export function hoyPy(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Asuncion" }).format(new Date());
}

export function sumarDias(fecha: string, n: number): string {
  const d = new Date(`${fecha}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function fechaLarga(fecha: string): string {
  const d = new Date(`${fecha}T12:00:00Z`);
  const t = new Intl.DateTimeFormat("es-PY", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(d);
  return t.charAt(0).toUpperCase() + t.slice(1);
}

export function esFecha(v: unknown): v is string {
  return typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(new Date(`${v}T12:00:00Z`).getTime());
}
