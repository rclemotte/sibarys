// Sibarys Agenda: tarifario por origen/destino y categoría de vehículo.

import { normalizar } from "./viajes";

export type Categoria = "auto" | "van" | "minibus" | "bus";
export type Moneda = "USD" | "PYG";

export const CATEGORIAS: { valor: Categoria; nombre: string; pax: string }[] = [
  { valor: "auto", nombre: "Auto", pax: "1 a 3 pax" },
  { valor: "van", nombre: "Van", pax: "4 a 9 pax" },
  { valor: "minibus", nombre: "Minibús", pax: "10 a 19 pax" },
  { valor: "bus", nombre: "Bus", pax: "20 pax o más" },
];

export type Tarifa = {
  id: string;
  cliente_id: string | null;
  origen: string | null;
  destino: string;
  categoria: Categoria;
  precio: number;
  moneda: Moneda;
  notas: string | null;
  activo: boolean;
};

/** Una fila del tarifario: un recorrido con el precio de cada categoría. */
export type Ruta = {
  origen: string | null;
  destino: string;
  moneda: Moneda;
  notas: string | null;
  precios: Partial<Record<Categoria, number>>;
};

export function agruparRutas(tarifas: Tarifa[]): Ruta[] {
  const m = new Map<string, Ruta>();
  for (const t of tarifas) {
    const k = `${(t.origen ?? "").toLowerCase()}|${t.destino.toLowerCase()}|${t.moneda}`;
    const r = m.get(k) ?? { origen: t.origen, destino: t.destino, moneda: t.moneda, notas: t.notas, precios: {} };
    r.precios[t.categoria] = Number(t.precio);
    if (!r.notas && t.notas) r.notas = t.notas;
    m.set(k, r);
  }
  return Array.from(m.values());
}

export function formatoPrecio(n: number | undefined, moneda: Moneda): string {
  if (n === undefined || n === null || Number.isNaN(n)) return "—";
  return moneda === "USD"
    ? `US$ ${n.toLocaleString("es-PY", { maximumFractionDigits: 2 })}`
    : `₲ ${n.toLocaleString("es-PY", { maximumFractionDigits: 0 })}`;
}

/** "27", "27,50", "US$ 27", "150.000" -> número */
export function leerPrecio(v: unknown, moneda: Moneda): number | null {
  if (typeof v === "number") return Number.isFinite(v) && v >= 0 ? v : null;
  let s = String(v ?? "").replace(/[^\d.,]/g, "");
  if (!s) return null;
  if (moneda === "PYG") s = s.replace(/[.,]/g, "");
  else if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

export type FilaTarifa = { origen: string | null; destino: string; precios: Partial<Record<Categoria, number>> };

function categoriaDe(texto: string): Categoria | null {
  const t = normalizar(texto);
  if (/MINI ?BUS/.test(t)) return "minibus";
  if (/\bBUS\b|OMNIBUS|MICRO/.test(t)) return "bus";
  if (/\bVAN\b|FURGON/.test(t)) return "van";
  if (/\bAUTO\b|SEDAN|\bCAR\b/.test(t)) return "auto";
  return null;
}

/**
 * Lee un tarifario como el del Sheraton: columnas Origen, Destino y una
 * columna de precio por categoría (Auto 1-3 Pax, Van 4-9 Pax, Minibus 10-19 Pax).
 */
export function leerTarifario(filas: unknown[][], moneda: Moneda): { filas: FilaTarifa[]; error?: string } {
  const txt = (v: unknown) => String(v ?? "").replace(/\s+/g, " ").trim();
  const iEnc = filas.findIndex((f) => {
    const n = (f || []).map((c) => normalizar(c));
    return n.includes("DESTINO");
  });
  if (iEnc < 0) return { filas: [], error: "No encontré la columna Destino." };
  const enc = (filas[iEnc] || []).map((c) => normalizar(c));
  const cOrigen = enc.indexOf("ORIGEN");
  const cDestino = enc.indexOf("DESTINO");
  // Categorías: en la fila de encabezados o en la siguiente
  const cats: { col: number; cat: Categoria }[] = [];
  let inicio = iEnc + 1;
  for (const i of [iEnc, iEnc + 1]) {
    (filas[i] || []).forEach((c, col) => {
      const cat = categoriaDe(txt(c));
      if (cat && !cats.some((x) => x.col === col)) cats.push({ col, cat });
    });
    if (cats.length && i === iEnc + 1) inicio = iEnc + 2;
  }
  if (!cats.length) return { filas: [], error: "No encontré columnas de precio (Auto, Van, Minibús, Bus)." };

  const res: FilaTarifa[] = [];
  for (const f of filas.slice(inicio)) {
    const destino = txt(f?.[cDestino]);
    if (!destino) continue;
    const precios: Partial<Record<Categoria, number>> = {};
    for (const { col, cat } of cats) {
      const p = leerPrecio(f?.[col], moneda);
      if (p !== null) precios[cat] = p;
    }
    if (!Object.keys(precios).length) continue;
    res.push({ origen: cOrigen >= 0 ? txt(f?.[cOrigen]) || null : null, destino, precios });
  }
  return { filas: res };
}
