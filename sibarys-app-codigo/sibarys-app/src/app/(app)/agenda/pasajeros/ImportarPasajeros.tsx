"use client";

import { useState, useTransition } from "react";
import { Download, FileSpreadsheet, Upload } from "lucide-react";
import { TIPOS_CLIENTE, normalizarCedula, type TipoCliente } from "@/lib/agenda";
import { importarPasajeros, type FilaImportar, type ResultadoImportar } from "../actions";

/** Columnas de la plantilla según el tipo de cliente. */
function columnas(tipo: TipoCliente): { clave: keyof FilaImportar; titulo: string; ejemplo: string }[] {
  const t = TIPOS_CLIENTE[tipo];
  const cols: { clave: keyof FilaImportar; titulo: string; ejemplo: string }[] = [
    { clave: "nombre", titulo: "Nombre y apellido", ejemplo: "Juan Pérez" },
    { clave: "cedula", titulo: "Cédula", ejemplo: "1234567" },
    { clave: "telefono", titulo: "Teléfono", ejemplo: "0981 123 456" },
  ];
  if (t.pideSede) cols.push({ clave: "sede", titulo: t.sede, ejemplo: tipo === "hotel" ? "Hotel Centro" : "Planta Luque" });
  if (t.pideTurno) cols.push({ clave: "turno", titulo: "Turno", ejemplo: "Mañana" });
  if (t.pideDireccion) {
    cols.push({ clave: "direccion", titulo: "Dirección", ejemplo: "Av. España 1234, Asunción" });
    cols.push({ clave: "ubicacion", titulo: "Ubicación (link de Google Maps)", ejemplo: "" });
  }
  return cols;
}

/** Para reconocer los encabezados aunque varíen un poco. */
function normalizar(s: string) {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z]/g, "");
}

const SINONIMOS: Record<keyof FilaImportar, string[]> = {
  nombre: ["nombreyapellido", "nombre", "nombres", "nombrecompleto", "pasajero", "funcionario"],
  cedula: ["cedula", "ci", "nrocedula", "documento", "cedulaidentidad"],
  telefono: ["telefono", "celular", "cel", "tel", "whatsapp"],
  sede: ["planta", "sede", "hotel", "base", "sucursal"],
  turno: ["turno", "horario"],
  direccion: ["direccion", "domicilio", "direccioncasa"],
  ubicacion: ["ubicacion", "ubicaciongooglemaps", "ubicacionlinkdegooglemaps", "maps", "linkmaps", "mapa"],
};

type Vista = { filas: FilaImportar[]; sinNombre: number; repetidas: number; archivo: string };

export default function ImportarPasajeros({
  clienteId,
  clienteNombre,
  tipo,
}: {
  clienteId: string;
  clienteNombre: string;
  tipo: TipoCliente;
}) {
  const [vista, setVista] = useState<Vista | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [resultado, setResultado] = useState<ResultadoImportar | null>(null);
  const [pendiente, start] = useTransition();
  const cols = columnas(tipo);

  async function descargarPlantilla() {
    const XLSX = await import("xlsx");
    const ws = XLSX.utils.aoa_to_sheet([cols.map((c) => c.titulo), cols.map((c) => c.ejemplo)]);
    ws["!cols"] = cols.map((c) => ({ wch: Math.max(14, c.titulo.length + 4) }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Pasajeros");
    XLSX.writeFile(wb, `Pasajeros - ${clienteNombre}.xlsx`);
  }

  async function leer(archivo: File) {
    setError(null);
    setResultado(null);
    setVista(null);
    try {
      const XLSX = await import("xlsx");
      const wb = XLSX.read(await archivo.arrayBuffer(), { type: "array" });
      const hoja = wb.Sheets[wb.SheetNames[0]];
      const filas = XLSX.utils.sheet_to_json<unknown[]>(hoja, { header: 1, defval: "", raw: false });
      if (filas.length < 2) return setError("El archivo no tiene filas para importar.");
      const encabezados = (filas[0] as unknown[]).map((h) => normalizar(String(h)));
      const indice: Partial<Record<keyof FilaImportar, number>> = {};
      (Object.keys(SINONIMOS) as (keyof FilaImportar)[]).forEach((clave) => {
        const i = encabezados.findIndex((h) => SINONIMOS[clave].includes(h));
        if (i >= 0) indice[clave] = i;
      });
      if (indice.nombre === undefined)
        return setError("No encontré la columna de nombre. Usá la plantilla para que las columnas coincidan.");

      const leidas: FilaImportar[] = filas.slice(1).map((f) => {
        const v = (k: keyof FilaImportar) => (indice[k] !== undefined ? String((f as unknown[])[indice[k]!] ?? "").trim() : "");
        return {
          nombre: v("nombre"),
          cedula: normalizarCedula(v("cedula")),
          telefono: v("telefono") || null,
          sede: v("sede") || null,
          turno: v("turno") || null,
          direccion: v("direccion") || null,
          ubicacion: v("ubicacion") || null,
        };
      });
      const conNombre = leidas.filter((r) => r.nombre);
      const vistas = new Set<string>();
      let repetidas = 0;
      const unicas = conNombre.filter((r) => {
        if (!r.cedula) return true;
        if (vistas.has(r.cedula)) {
          repetidas++;
          return false;
        }
        vistas.add(r.cedula);
        return true;
      });
      setVista({ filas: unicas, sinNombre: leidas.length - conNombre.length, repetidas, archivo: archivo.name });
    } catch {
      setError("No se pudo leer el archivo. Tiene que ser un Excel (.xlsx o .xls) o un CSV.");
    }
  }

  function importar() {
    if (!vista) return;
    start(async () => {
      const r = await importarPasajeros(clienteId, vista.filas);
      if (r.error) setError(r.error);
      else {
        setResultado(r);
        setVista(null);
      }
    });
  }

  const t = TIPOS_CLIENTE[tipo];
  return (
    <div className="card space-y-4">
      <div className="flex items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-ok-suave text-ok">
          <FileSpreadsheet size={22} strokeWidth={2.4} />
        </span>
        <div>
          <h3 className="font-extrabold">Cargar desde Excel</h3>
          <p className="text-sm font-semibold text-suave">
            Bajá la plantilla, completala y subila. Si una cédula ya existe, se actualizan sus datos (las celdas vacías no borran nada).
            {t.pideSede ? ` Las ${t.sedes.toLowerCase()} que no existan se crean solas.` : ""}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={descargarPlantilla} className="btn-ghost">
          <Download size={18} strokeWidth={2.4} /> Bajar plantilla
        </button>
        <label className="btn-ghost cursor-pointer">
          <Upload size={18} strokeWidth={2.4} /> Elegir archivo
          <input
            type="file"
            accept=".xlsx,.xls,.csv"
            className="sr-only"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) leer(f);
              e.target.value = "";
            }}
          />
        </label>
      </div>

      {error ? <p className="rounded-xl bg-error-suave px-3 py-2 text-sm font-semibold text-error">{error}</p> : null}

      {vista ? (
        <div className="space-y-3 rounded-2xl bg-fondo p-4">
          <p className="text-sm font-semibold">
            <b>{vista.archivo}</b>: {vista.filas.length} pasajeros para importar
            {vista.repetidas ? ` · ${vista.repetidas} cédulas repetidas en el archivo (se toma la primera)` : ""}
            {vista.sinNombre ? ` · ${vista.sinNombre} filas sin nombre (se ignoran)` : ""}
          </p>
          <div className="max-h-64 overflow-auto rounded-xl border border-linea bg-white">
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 bg-white">
                <tr className="text-xs uppercase tracking-wide text-tenue">
                  {cols.map((c) => (
                    <th key={c.clave} className="px-3 py-2 font-extrabold">
                      {c.titulo}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {vista.filas.slice(0, 50).map((f, i) => (
                  <tr key={i} className="border-t border-linea">
                    {cols.map((c) => (
                      <td key={c.clave} className="max-w-[220px] truncate px-3 py-1.5 font-semibold">
                        {f[c.clave] || <span className="text-tenue">—</span>}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {vista.filas.length > 50 ? <p className="text-xs text-tenue">Se muestran las primeras 50.</p> : null}
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={importar} disabled={pendiente || vista.filas.length === 0} className="btn-primary">
              {pendiente ? "Importando…" : `Importar ${vista.filas.length} pasajeros`}
            </button>
            <button type="button" onClick={() => setVista(null)} className="btn-ghost" disabled={pendiente}>
              Cancelar
            </button>
          </div>
        </div>
      ) : null}

      {resultado ? (
        <p className="rounded-xl bg-ok-suave px-3 py-2 text-sm font-semibold text-ok">
          Listo: {resultado.nuevos} nuevos y {resultado.actualizados} actualizados
          {resultado.sedesNuevas ? `, y se crearon ${resultado.sedesNuevas} ${t.sedes.toLowerCase()}` : ""}.
        </p>
      ) : null}
    </div>
  );
}
