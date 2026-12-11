"use client";

import { useState } from "react";
import { Download } from "lucide-react";

export type Hoja = { nombre: string; filas: Record<string, string | number>[] };

/** Descarga las hojas del reporte en un Excel. */
export default function DescargarExcel({ archivo, hojas }: { archivo: string; hojas: Hoja[] }) {
  const [cargando, setCargando] = useState(false);
  async function descargar() {
    setCargando(true);
    try {
      const XLSX = await import("xlsx");
      const wb = XLSX.utils.book_new();
      for (const h of hojas) {
        const ws = XLSX.utils.json_to_sheet(h.filas.length ? h.filas : [{ "": "Sin datos" }]);
        const cols = Object.keys(h.filas[0] ?? {});
        ws["!cols"] = cols.map((c) => ({
          wch: Math.min(48, Math.max(c.length, ...h.filas.slice(0, 200).map((f) => String(f[c] ?? "").length)) + 2),
        }));
        XLSX.utils.book_append_sheet(wb, ws, h.nombre.slice(0, 31));
      }
      XLSX.writeFile(wb, archivo);
    } finally {
      setCargando(false);
    }
  }
  return (
    <button type="button" className="btn-ghost" onClick={descargar} disabled={cargando}>
      <Download size={19} /> {cargando ? "Armando…" : "Descargar Excel"}
    </button>
  );
}
