// Sibarys Agenda: tramos (recorridos fijos de clientes industriales), paradas y horarios.

import { horaCorta } from "./viajes";

export type Tramo = {
  id: string;
  cliente_id: string;
  nombre: string;
  sede_id: string | null;
  descripcion: string | null;
  precio: number | null;
  moneda: "USD" | "PYG";
  activo: boolean;
};

export type Parada = {
  id: string;
  tramo_id: string;
  orden: number;
  nombre: string;
  direccion: string | null;
  ubicacion: string | null;
  minutos: number | null;
};

export type Sentido = "entrada" | "salida";

export type Horario = {
  id: string;
  tramo_id: string;
  sentido: Sentido;
  hora: string;
  dias: number[];
  conductor: string | null;
  movil: string | null;
  conductor_alt: string | null;
  movil_alt: string | null;
  rotacion_desde: string | null;
  pasajeros: string | null;
  notas: string | null;
  activo: boolean;
};

export const SENTIDOS: Record<Sentido, { nombre: string; ayuda: string }> = {
  entrada: { nombre: "Entrada", ayuda: "De las paradas a la planta" },
  salida: { nombre: "Salida", ayuda: "De la planta a las paradas" },
};

export const DIAS = [
  { n: 1, corto: "L", nombre: "Lunes" },
  { n: 2, corto: "M", nombre: "Martes" },
  { n: 3, corto: "X", nombre: "Miércoles" },
  { n: 4, corto: "J", nombre: "Jueves" },
  { n: 5, corto: "V", nombre: "Viernes" },
  { n: 6, corto: "S", nombre: "Sábado" },
  { n: 7, corto: "D", nombre: "Domingo" },
];

/** "L a V", "L a S", "Todos los días", "L, X, V" */
export function textoDias(dias: number[]): string {
  const d = Array.from(new Set(dias)).sort();
  if (d.length === 7) return "Todos los días";
  if (d.length === 0) return "Ningún día";
  const seguidos = d.every((x, i) => i === 0 || x === d[i - 1] + 1);
  const c = (n: number) => DIAS[n - 1].corto;
  if (seguidos && d.length > 2) return `${c(d[0])} a ${c(d[d.length - 1])}`;
  return d.map(c).join(", ");
}

/** Día de la semana ISO (1 = lunes) de una fecha yyyy-mm-dd. */
export function diaSemana(fecha: string): number {
  const d = new Date(`${fecha}T12:00:00Z`).getUTCDay();
  return d === 0 ? 7 : d;
}

/** Con rotación: a quién le toca ese día (día por medio desde rotacion_desde). */
export function turnoDelDia(h: Horario, fecha: string): { conductor: string | null; movil: string | null } {
  if (!h.conductor_alt || !h.rotacion_desde) return { conductor: h.conductor, movil: h.movil };
  const dias = Math.round(
    (new Date(`${fecha}T12:00:00Z`).getTime() - new Date(`${h.rotacion_desde}T12:00:00Z`).getTime()) / 86400000
  );
  const primero = ((dias % 2) + 2) % 2 === 0;
  return primero
    ? { conductor: h.conductor, movil: h.movil }
    : { conductor: h.conductor_alt, movil: h.movil_alt || h.movil };
}

/** Hora de cada parada según la salida y los minutos de cada una. */
export function horaParada(salida: string, minutos: number | null): string | null {
  if (minutos === null || minutos === undefined) return null;
  const [h, m] = salida.slice(0, 5).split(":").map(Number);
  const t = (h * 60 + m + minutos) % 1440;
  return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
}

/** Texto del recorrido para el viaje: "SAN LORENZO 06:00 · TERMINAL 06:15 · …" */
export function textoRecorrido(h: Horario, paradas: Parada[]): string {
  const orden = h.sentido === "entrada" ? paradas : [...paradas].reverse();
  return orden
    .map((p) => {
      const hr = h.sentido === "entrada" ? horaParada(h.hora, p.minutos) : null;
      return hr ? `${p.nombre} ${hr}` : p.nombre;
    })
    .join(" · ");
}

export function resumenHorario(h: Horario): string {
  return `${SENTIDOS[h.sentido].nombre} ${horaCorta(h.hora)} · ${textoDias(h.dias)}`;
}

export type OpcionParada = { id: string; nombre: string; tramo: string };
