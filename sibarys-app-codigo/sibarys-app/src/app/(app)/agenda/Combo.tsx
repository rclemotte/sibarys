"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Plus, X } from "lucide-react";
import { normalizar } from "@/lib/viajes";

export type Opcion = { valor: string; texto: string; detalle?: string | null };

/**
 * Selector con buscador: solo se puede elegir de la lista (no texto libre).
 * `alAgregar` muestra "Agregar …" para dar de alta lo que falta.
 */
export default function Combo({
  nombre,
  opciones,
  valor,
  alCambiar,
  placeholder = "Elegí…",
  alAgregar,
  textoAgregar = "Agregar",
  requerido,
  antes,
  vacio = "Sin resultados",
  limpiable = true,
}: {
  nombre?: string;
  opciones: Opcion[];
  valor: string;
  alCambiar: (v: string) => void;
  placeholder?: string;
  alAgregar?: (busqueda: string) => void;
  textoAgregar?: string;
  requerido?: boolean;
  /** Lo que estaba escrito antes (viajes viejos de la planilla) */
  antes?: string | null;
  vacio?: string;
  limpiable?: boolean;
}) {
  const [abierto, setAbierto] = useState(false);
  const [busqueda, setBusqueda] = useState("");
  const [activo, setActivo] = useState(0);
  const caja = useRef<HTMLDivElement>(null);
  const entrada = useRef<HTMLInputElement>(null);
  const elegida = opciones.find((o) => o.valor === valor);

  const filtradas = useMemo(() => {
    const q = normalizar(busqueda);
    const lista = q ? opciones.filter((o) => normalizar(`${o.texto} ${o.detalle ?? ""}`).includes(q)) : opciones;
    return lista.slice(0, 60);
  }, [busqueda, opciones]);

  useEffect(() => {
    function fuera(e: MouseEvent) {
      if (caja.current && !caja.current.contains(e.target as Node)) setAbierto(false);
    }
    document.addEventListener("mousedown", fuera);
    return () => document.removeEventListener("mousedown", fuera);
  }, []);

  function elegir(v: string) {
    alCambiar(v);
    setAbierto(false);
    setBusqueda("");
  }

  return (
    <div ref={caja} className="relative">
      {nombre ? <input type="hidden" name={nombre} value={valor} /> : null}
      <button
        type="button"
        onClick={() => setAbierto((a) => !a)}
        className={`field flex items-center justify-between gap-2 text-left ${!elegida && requerido ? "ring-1 ring-alerta/50" : ""}`}
        aria-haspopup="listbox"
        aria-expanded={abierto}
      >
        <span className={`min-w-0 truncate ${elegida ? "font-bold text-tinta" : "text-tenue"}`}>
          {elegida ? elegida.texto : antes ? `Antes: ${antes} — elegí de la lista` : placeholder}
        </span>
        <span className="flex shrink-0 items-center gap-1 text-suave">
          {elegida && limpiable ? (
            <X
              size={16}
              role="button"
              aria-label="Quitar"
              onClick={(e) => {
                e.stopPropagation();
                alCambiar("");
              }}
            />
          ) : null}
          <ChevronDown size={18} />
        </span>
      </button>
      {abierto ? (
        <div className="absolute z-40 mt-1 w-full overflow-hidden rounded-2xl border border-linea bg-white shadow-flotante">
          <input
            ref={entrada}
            autoFocus
            value={busqueda}
            onChange={(e) => {
              setBusqueda(e.target.value);
              setActivo(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setActivo((a) => Math.min(a + 1, filtradas.length - 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActivo((a) => Math.max(a - 1, 0));
              } else if (e.key === "Enter") {
                e.preventDefault();
                if (filtradas[activo]) elegir(filtradas[activo].valor);
              } else if (e.key === "Escape") setAbierto(false);
            }}
            placeholder="Buscar…"
            className="w-full border-b border-linea px-4 py-3 text-sm outline-none"
          />
          <ul role="listbox" className="max-h-64 overflow-y-auto py-1">
            {filtradas.map((o, i) => (
              <li key={o.valor}>
                <button
                  type="button"
                  onMouseEnter={() => setActivo(i)}
                  onClick={() => elegir(o.valor)}
                  className={`flex w-full items-center justify-between gap-2 px-4 py-2 text-left text-sm ${i === activo ? "bg-brand-suave" : ""}`}
                >
                  <span className="min-w-0">
                    <span className="block truncate font-bold">{o.texto}</span>
                    {o.detalle ? <span className="block truncate text-xs text-suave">{o.detalle}</span> : null}
                  </span>
                  {o.valor === valor ? <Check size={16} className="shrink-0 text-brand" /> : null}
                </button>
              </li>
            ))}
            {!filtradas.length ? <li className="px-4 py-2 text-sm text-suave">{vacio}</li> : null}
          </ul>
          {alAgregar ? (
            <button
              type="button"
              onClick={() => {
                alAgregar(busqueda);
                setAbierto(false);
                setBusqueda("");
              }}
              className="flex w-full items-center gap-2 border-t border-linea px-4 py-3 text-left text-sm font-extrabold text-brand-dark hover:bg-brand-suave"
            >
              <Plus size={16} /> {textoAgregar}
              {busqueda ? ` “${busqueda}”` : ""}
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
