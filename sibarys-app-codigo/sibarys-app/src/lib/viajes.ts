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
  /** Número de vuelo (tripulaciones, aeropuerto) */
  vuelo?: string | null;
  /** Tramo fijo o variable (si no se eligió: fijo si salió de un tramo) */
  servicio?: "fijo" | "variable" | null;
  estado: EstadoViaje;
  desde_lugar_id?: string | null;
  hasta_lugar_id?: string | null;
  tramo_id?: string | null;
  creado_por?: string | null;
  creado_en?: string | null;
  actualizado_por?: string | null;
  actualizado_en?: string | null;
};

export const ESTADOS: Record<EstadoViaje, { nombre: string; tono: Tono }> = {
  pendiente: { nombre: "Sin asignar", tono: "error" },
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

/* ------------------------ Reconocer conductor y móvil ------------------------ */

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

/* ---------------------- Empresas de la planilla -> clientes ---------------------- */

/**
 * Nombre base de la empresa para agrupar variantes de la planilla:
 * "PARGLASS TRAMO 1", "PARGLASS M2" -> "PARGLASS"; "F Y F" y "FYF" quedan iguales.
 */
export function empresaBase(texto: string | null): string {
  let t = normalizar(texto).replace(/^HOTEL\s+/, "");
  t = t.replace(/\s+(TRAMO|TRM|MOVIL|TURNO|T|M)(\s|\d).*$/, "");
  t = t.replace(/(\s+\d+)+$/, "");
  return t.trim();
}

/** Clave para comparar variantes (sin espacios). */
export function claveEmpresa(texto: string | null): string {
  return empresaBase(texto).replace(/\s/g, "");
}

/** Adivina el tipo de cliente por el nombre; después se puede corregir en la ficha. */
export function adivinarTipo(texto: string | null): "industrial" | "tripulacion" | "diplomacia" | "hotel" {
  const t = normalizar(texto);
  if (/HOTEL|SHERATON|ALOFT|DAZZLER|IBIS|HILTON|GRANADOS|BOURBON|ESPLENDOR|CROWNE|HOLIDAY|MERIT|WYNDHAM|POSADA/.test(t)) return "hotel";
  if (/LATAM|\bLAN\b|LANCARGO|AERO|\bAE ARG|\bAER ARG|\bA ARG|\bAR ARG|ARG$|GOL\b|AZUL|COPA|AVIANCA|AMASZONAS|PARANAIR|UABL|TRIPUL|CARGO/.test(t))
    return "tripulacion";
  if (/EMB\b|EMBAJADA|CONSUL|\bOEA\b|\bO E I\b|\bOEI\b|\bONU\b|\bBID\b|TEAM USA|MINISTERIO|PRESIDENCIA|DIPLOM|FUNDACION|PARTICULAR|EVENTO/.test(t))
    return "diplomacia";
  return "industrial";
}

/** Nombre lindo para un cliente creado desde la planilla: "PARGLASS TRAMO 1" -> "PARGLASS". */
export function nombreCliente(texto: string | null): string {
  return empresaBase(texto) || String(texto ?? "").trim();
}

/** Distancia de edición (con transposiciones), para reconocer errores de tipeo. */
function distancia(a: string, b: string): number {
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) {
      const c = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  return d[a.length][b.length];
}

export type GrupoEmpresa = { nombre: string; clave: string; viajes: number; variantes: string[] };

/**
 * Agrupa cómo se escribió cada empresa en la planilla: variantes ("PARGLASS M2"),
 * espacios ("F Y F") y errores de tipeo ("SHEARTON") van al grupo más usado.
 */
export function agruparEmpresas(empresas: { texto: string; n: number }[]): GrupoEmpresa[] {
  const porClave = new Map<string, { n: number; variantes: Map<string, number> }>();
  for (const e of empresas) {
    const k = claveEmpresa(e.texto);
    if (!k) continue;
    const g = porClave.get(k) ?? { n: 0, variantes: new Map() };
    g.n += e.n;
    g.variantes.set(e.texto, (g.variantes.get(e.texto) ?? 0) + e.n);
    porClave.set(k, g);
  }
  const ordenadas = Array.from(porClave.entries()).sort((a, b) => b[1].n - a[1].n);
  const grupos: { clave: string; n: number; variantes: Map<string, number> }[] = [];
  for (const [k, g] of ordenadas) {
    const tolerancia = (len: number) => (len >= 9 ? 2 : len >= 5 ? 1 : 0);
    const destino = grupos.find((x) => {
      const tol = tolerancia(Math.min(x.clave.length, k.length));
      return tol > 0 && Math.abs(x.clave.length - k.length) <= tol && distancia(x.clave, k) <= tol;
    });
    if (destino) {
      destino.n += g.n;
      g.variantes.forEach((n, v) => destino.variantes.set(v, (destino.variantes.get(v) ?? 0) + n));
    } else grupos.push({ clave: k, n: g.n, variantes: new Map(g.variantes) });
  }
  return grupos.map((g) => {
    const variantes = Array.from(g.variantes.entries()).sort((a, b) => b[1] - a[1]);
    return { nombre: nombreCliente(variantes[0][0]), clave: g.clave, viajes: g.n, variantes: variantes.map(([v]) => v) };
  });
}

/** Texto de WhatsApp de un viaje (o varios) para el conductor. */
export function lineaViaje(v: Viaje): string {
  return [
    `*${horaCorta(v.hora)}* ${v.empresa ?? ""}`.trim(),
    v.pasajeros ? `Pax: ${v.pasajeros}` : null,
    `${v.desde ?? "—"} → ${v.hasta ?? "—"}`,
    v.vuelo ? `Vuelo: ${v.vuelo}` : null,
    v.movil ? `Móvil: ${v.movil}` : null,
    v.espera ? `Espera: ${v.espera}` : null,
    v.notas ? v.notas : null,
  ]
    .filter(Boolean)
    .join("\n");
}

/**
 * Nombre de pila para saludar. Los conductores del sistema están cargados con el
 * apellido primero ("Rojas Fernandez Marcelo Adrian" -> Marcelo); los nombres de
 * la planilla vienen con el nombre primero ("Adolfino Villalba" -> Adolfino).
 */
export function nombreDePila(nombre: string | null, apellidoPrimero = false): string {
  const p = (nombre ?? "").trim().split(/\s+/).filter(Boolean);
  if (!p.length) return "";
  const w = apellidoPrimero ? (p.length >= 3 ? p[2] : p[p.length - 1]) : p[0];
  const l = w.toLowerCase();
  return l.charAt(0).toUpperCase() + l.slice(1);
}

export function saludo(conductor: string | null, apellidoPrimero = false): string {
  const pila = nombreDePila(conductor, apellidoPrimero);
  return pila ? `Hola ${pila}` : "Hola";
}

/** "Hoy, martes 15/12" si es hoy; si no, "Miércoles 16/12". */
export function fechaMensaje(fecha: string): string {
  const d = new Date(`${fecha}T12:00:00Z`);
  const dia = new Intl.DateTimeFormat("es-PY", { timeZone: "UTC", weekday: "long" }).format(d);
  const corta = `${fecha.slice(8, 10)}/${fecha.slice(5, 7)}`;
  if (fecha === hoyPy()) return `Hoy, ${dia} ${corta}`;
  if (fecha === sumarDias(hoyPy(), 1)) return `Mañana, ${dia} ${corta}`;
  return `${dia.charAt(0).toUpperCase() + dia.slice(1)} ${corta}`;
}

/** Un solo traslado, para mandarlo de a uno. */
export function mensajeViaje(v: Viaje): string {
  return `${saludo(v.conductor)}, te paso un traslado para el ${fechaLarga(v.fecha).toLowerCase()}:\n\n${lineaViaje(v)}\n\nPor favor confirmá que lo recibiste 👍`;
}

/* --------------------------- Lugares y pasajeros --------------------------- */

/** Desde/hasta especial: la casa de cada pasajero (dirección de su ficha). */
export const DOMICILIO = "DOMICILIO";

export type Lugar = { id: string; nombre: string; direccion: string | null; ubicacion: string | null; activo: boolean };

/** Títulos que no van en el nombre del pasajero: solo nombre y apellido. */
const TITULOS = /^(CMT|CMTE|CTE|COMANDANTE|CAP|CAPT|CAPITAN|SR|SRA|SRTA|SENOR|SENORA|DR|DRA|DOCTOR|DOCTORA|ING|LIC|ARQ|PROF|TCO|ABOG|MR|MRS|MS|MISS|SIR|TC|CNEL|GRAL|TTE|SGTO|EMB|EMBAJADOR|EMBAJADORA|PAX|COPILOTO|PILOTO)$/;

/** Valida nombre y apellido de un pasajero nuevo. Devuelve el error o null. */
export function errorNombrePasajero(nombre: string, apellido: string): string | null {
  const n = normalizar(nombre);
  const a = normalizar(apellido);
  if (n.length < 2 || a.length < 2) return "Poné el nombre y el apellido.";
  if (/\d/.test(`${n} ${a}`)) return "El nombre no puede tener números ni horarios.";
  const palabras = `${n} ${a}`.split(" ");
  if (palabras.some((p) => TITULOS.test(p))) return "Sin títulos (CMT, Sr., Dr., etc.): solo nombre y apellido.";
  if (palabras.some((p) => p.length === 1)) return "Escribí el nombre y el apellido completos, sin iniciales.";
  return null;
}

/** "juan  PÉREZ" -> "Juan Pérez" */
export function nombrePropio(v: string): string {
  return v
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase()
    .replace(/(^|[\s-])(\p{L})/gu, (_m, a: string, b: string) => a + b.toUpperCase());
}

/** Teléfono para wa.me: solo números, con 595 adelante. Null si no sirve. */
export function telefonoWhatsapp(tel: string | null | undefined): string | null {
  let d = String(tel ?? "").replace(/\D/g, "");
  if (!d) return null;
  if (d.startsWith("00")) d = d.slice(2);
  if (d.startsWith("0")) d = "595" + d.slice(1);
  else if (d.length === 9 && d.startsWith("9")) d = "595" + d;
  return d.length >= 11 ? d : null;
}

/** Tipo de servicio del traslado: lo elegido, o fijo si salió de un tramo. */
export function servicioDe(v: { servicio?: string | null; tramo_id?: string | null }): "fijo" | "variable" {
  return v.servicio === "fijo" || v.servicio === "variable" ? v.servicio : v.tramo_id ? "fijo" : "variable";
}
export const NOMBRE_SERVICIO = { fijo: "Tramo fijo", variable: "Tramo variable" } as const;
