// Reportes de la Agenda: por cliente, conductor, móvil y control. Cálculos puros.

import { ESTADOS, horaCorta, normalizar, type EstadoViaje } from "./viajes";

export type ViajeRep = {
  id: string;
  fecha: string;
  hora: string | null;
  cliente_id: string | null;
  empresa: string | null;
  conductor: string | null;
  movil: string | null;
  vehiculo_id: string | null;
  pasajeros: string | null;
  desde: string | null;
  hasta: string | null;
  estado: EstadoViaje;
};

type Base = { viajes: number; finalizados: number; cancelados: number; otros: number; dias: Set<string> };
const nuevo = (): Base => ({ viajes: 0, finalizados: 0, cancelados: 0, otros: 0, dias: new Set() });
function sumar(b: Base, v: ViajeRep) {
  b.viajes++;
  if (v.estado === "finalizado") b.finalizados++;
  else if (v.estado === "cancelado") b.cancelados++;
  else b.otros++;
  if (v.estado !== "cancelado") b.dias.add(v.fecha);
}
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 1000) / 10 : 0);

export type FilaCliente = { nombre: string; vinculado: boolean; viajes: number; finalizados: number; cancelados: number; otros: number; dias: number; pctCancel: number };

export function porCliente(viajes: ViajeRep[], clientes: Map<string, string>): FilaCliente[] {
  const m = new Map<string, Base & { nombre: string; vinculado: boolean }>();
  for (const v of viajes) {
    const vinc = Boolean(v.cliente_id && clientes.has(v.cliente_id));
    const nombre = vinc ? clientes.get(v.cliente_id!)! : (v.empresa ?? "Sin empresa").toUpperCase().trim();
    const k = vinc ? `c:${v.cliente_id}` : `t:${normalizar(nombre)}`;
    const b = m.get(k) ?? { ...nuevo(), nombre, vinculado: vinc };
    sumar(b, v);
    m.set(k, b);
  }
  return Array.from(m.values())
    .map((b) => ({ nombre: b.nombre, vinculado: b.vinculado, viajes: b.viajes, finalizados: b.finalizados, cancelados: b.cancelados, otros: b.otros, dias: b.dias.size, pctCancel: pct(b.cancelados, b.viajes) }))
    .sort((a, b) => b.viajes - a.viajes);
}

export type FilaConductor = { nombre: string; viajes: number; finalizados: number; cancelados: number; dias: number; porDia: number; primera: string; ultima: string; clientes: string };

export function porConductor(viajes: ViajeRep[], clientes: Map<string, string>): FilaConductor[] {
  const m = new Map<string, Base & { nombre: string; horas: string[]; cli: Map<string, number> }>();
  for (const v of viajes) {
    if (!v.conductor) continue;
    const k = normalizar(v.conductor);
    const b = m.get(k) ?? { ...nuevo(), nombre: v.conductor.toUpperCase().trim(), horas: [] as string[], cli: new Map<string, number>() };
    sumar(b, v);
    if (v.hora && v.estado !== "cancelado") b.horas.push(v.hora.slice(0, 5));
    const c = (v.cliente_id && clientes.get(v.cliente_id)) || (v.empresa ?? "").toUpperCase().trim();
    if (c) b.cli.set(c, (b.cli.get(c) ?? 0) + 1);
    m.set(k, b);
  }
  return Array.from(m.values())
    .map((b) => {
      const hs = [...b.horas].sort();
      const activos = b.viajes - b.cancelados;
      return {
        nombre: b.nombre,
        viajes: activos,
        finalizados: b.finalizados,
        cancelados: b.cancelados,
        dias: b.dias.size,
        porDia: b.dias.size ? Math.round((activos / b.dias.size) * 10) / 10 : 0,
        primera: hs[0] ?? "—",
        ultima: hs[hs.length - 1] ?? "—",
        clientes: Array.from(b.cli.entries())
          .sort((x, y) => y[1] - x[1])
          .slice(0, 3)
          .map(([n, c]) => `${n} (${c})`)
          .join(", "),
      };
    })
    .sort((a, b) => b.viajes - a.viajes);
}

export type FilaMovil = { nombre: string; vehiculoId: string | null; viajes: number; dias: number; conductores: number; litros: number | null; gasto: number | null };

export function porMovil(
  viajes: ViajeRep[],
  combustible: Map<string, { litros: number; gasto: number }>
): FilaMovil[] {
  const m = new Map<string, Base & { nombre: string; vid: string | null; cond: Set<string> }>();
  for (const v of viajes) {
    if (!v.movil || v.estado === "cancelado") continue;
    const k = v.vehiculo_id ? `v:${v.vehiculo_id}` : `t:${normalizar(v.movil)}`;
    const b = m.get(k) ?? { ...nuevo(), nombre: v.movil.toUpperCase().trim(), vid: v.vehiculo_id, cond: new Set() };
    sumar(b, v);
    if (v.conductor) b.cond.add(normalizar(v.conductor));
    m.set(k, b);
  }
  return Array.from(m.values())
    .map((b) => {
      const c = b.vid ? combustible.get(b.vid) : undefined;
      return { nombre: b.nombre, vehiculoId: b.vid, viajes: b.viajes, dias: b.dias.size, conductores: b.cond.size, litros: c ? c.litros : null, gasto: c ? c.gasto : null };
    })
    .sort((a, b) => b.viajes - a.viajes);
}

export type Cruce = { fecha: string; quien: string; tipo: "conductor" | "móvil"; a: string; b: string };

/** Mismo conductor o móvil con dos viajes distintos a menos de 40 minutos. */
export function cruces(viajes: ViajeRep[]): Cruce[] {
  const res: Cruce[] = [];
  const porDia = new Map<string, ViajeRep[]>();
  for (const v of viajes) if (v.hora && v.estado !== "cancelado") porDia.set(v.fecha, [...(porDia.get(v.fecha) ?? []), v]);
  const min = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));
  const desc = (v: ViajeRep) => `${horaCorta(v.hora)} ${v.empresa ?? ""} (${v.desde ?? "—"} → ${v.hasta ?? "—"})`;
  porDia.forEach((vs, fecha) => {
    for (let i = 0; i < vs.length; i++)
      for (let j = i + 1; j < vs.length; j++) {
        const a = vs[i];
        const b = vs[j];
        if (Math.abs(min(a.hora!) - min(b.hora!)) >= 40) continue;
        if (normalizar(a.desde) === normalizar(b.desde) && normalizar(a.hasta) === normalizar(b.hasta)) continue;
        if (a.conductor && normalizar(a.conductor) === normalizar(b.conductor))
          res.push({ fecha, quien: a.conductor.toUpperCase(), tipo: "conductor", a: desc(a), b: desc(b) });
        else if (a.movil && normalizar(a.movil) === normalizar(b.movil))
          res.push({ fecha, quien: a.movil.toUpperCase(), tipo: "móvil", a: desc(a), b: desc(b) });
      }
  });
  return res.sort((x, y) => x.fecha.localeCompare(y.fecha));
}

/** Viajes por día (para el gráfico). */
export function porDia(viajes: ViajeRep[]): { fecha: string; viajes: number; cancelados: number }[] {
  const m = new Map<string, { viajes: number; cancelados: number }>();
  for (const v of viajes) {
    const d = m.get(v.fecha) ?? { viajes: 0, cancelados: 0 };
    if (v.estado === "cancelado") d.cancelados++;
    else d.viajes++;
    m.set(v.fecha, d);
  }
  return Array.from(m.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([fecha, d]) => ({ fecha, ...d }));
}

export const nombreEstado = (e: EstadoViaje) => ESTADOS[e].nombre;
