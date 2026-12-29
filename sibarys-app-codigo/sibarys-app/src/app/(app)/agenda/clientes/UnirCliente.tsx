"use client";

import { useEffect, useMemo, useState } from "react";
import { useFormState, useFormStatus } from "react-dom";
import { Search, X } from "lucide-react";
import { buscarSueltos, unirClientes, type Estado } from "../actions";
import Mensaje from "../Mensaje";
import { normalizar } from "@/lib/viajes";

function Boton({ n, nombre }: { n: number; nombre: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn-primary" disabled={pending || n === 0}>
      {pending ? "Uniendo…" : n ? `Sumar ${n} a ${nombre}` : "Elegí los clientes"}
    </button>
  );
}

/**
 * Sumar a ESTE cliente otros que son el mismo escrito distinto (ej. "AE ARG", "AER ARG").
 * Se pueden elegir varios y buscar. Este se queda; los elegidos se borran y todo pasa a este.
 */
export default function UnirCliente({ id, nombre, otros }: { id: string; nombre: string; otros: { id: string; nombre: string }[] }) {
  const [estado, accion] = useFormState<Estado, FormData>(unirClientes, {});
  const [q, setQ] = useState("");
  const [elegidos, setElegidos] = useState<string[]>([]);
  const [sueltos, setSueltos] = useState<string[]>([]);
  const [encontrados, setEncontrados] = useState<{ texto: string; n: number }[]>([]);
  useEffect(() => {
    const t = q.trim();
    if (t.length < 2) return setEncontrados([]);
    const h = setTimeout(() => buscarSueltos(t).then(setEncontrados).catch(() => setEncontrados([])), 300);
    return () => clearTimeout(h);
  }, [q]);
  const lista = useMemo(() => {
    const t = normalizar(q);
    return otros.filter((c) => !elegidos.includes(c.id) && (!t || normalizar(c.nombre).includes(t))).slice(0, 30);
  }, [q, otros, elegidos]);
  const nombreDe = (x: string) => otros.find((c) => c.id === x)?.nombre ?? x;

  return (
    <form
      action={(fd) => {
        accion(fd);
        setElegidos([]);
        setSueltos([]);
      }}
      className="space-y-2"
    >
      <input type="hidden" name="id" value={id} />
      {elegidos.map((x) => (
        <input key={x} type="hidden" name="origen" value={x} />
      ))}
      {sueltos.map((x) => (
        <input key={x} type="hidden" name="suelto" value={x} />
      ))}
      <p className="text-sm font-semibold text-suave">
        ¿Hay otros clientes, o nombres escritos en traslados &quot;sin vincular&quot;, que en realidad son <b>{nombre}</b>? Buscalos y
        elegilos: sus traslados, plantas, pasajeros y tarifas pasan a <b>{nombre}</b>, que se queda con este nombre, y los otros
        clientes se borran.
      </p>

      {elegidos.length || sueltos.length ? (
        <ul className="flex flex-wrap gap-1.5">
          {sueltos.map((x) => (
            <li key={x} className="inline-flex items-center gap-1 rounded-full bg-fondo px-3 py-1 text-sm font-bold text-tinta">
              {x} <span className="text-xs font-semibold text-tenue">(sin vincular)</span>
              <button type="button" onClick={() => setSueltos((e) => e.filter((y) => y !== x))} aria-label={`Quitar ${x}`}>
                <X size={14} />
              </button>
            </li>
          ))}
          {elegidos.map((x) => (
            <li key={x} className="inline-flex items-center gap-1 rounded-full bg-brand-suave px-3 py-1 text-sm font-bold text-brand-dark">
              {nombreDe(x)}
              <button type="button" onClick={() => setElegidos((e) => e.filter((y) => y !== x))} aria-label={`Quitar ${nombreDe(x)}`}>
                <X size={14} />
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-tenue" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Buscar cliente para sumar…"
          className="field pl-9"
          autoComplete="off"
        />
      </div>
      {q ? (
        <ul className="max-h-56 max-w-md overflow-auto rounded-2xl border border-linea bg-white">
          {lista.length || encontrados.some((e) => !sueltos.includes(e.texto)) ? (
            [...lista.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => {
                    setElegidos((e) => [...e, c.id]);
                    setQ("");
                  }}
                  className="block w-full px-3 py-2 text-left text-sm font-semibold hover:bg-fondo"
                >
                  {c.nombre}
                </button>
              </li>
            )),
            ...encontrados
              .filter((e) => !sueltos.includes(e.texto))
              .map((e) => (
                <li key={`s:${e.texto}`}>
                  <button
                    type="button"
                    onClick={() => {
                      setSueltos((x) => [...x, e.texto]);
                      setQ("");
                    }}
                    className="block w-full px-3 py-2 text-left text-sm font-semibold hover:bg-fondo"
                  >
                    {e.texto}{" "}
                    <span className="text-xs font-semibold text-tenue">
                      (sin vincular · {e.n} traslado{e.n === 1 ? "" : "s"})
                    </span>
                  </button>
                </li>
              ))]
          ) : (
            <li className="px-3 py-2 text-sm text-suave">No encontré ese cliente.</li>
          )}
        </ul>
      ) : null}

      <Boton n={elegidos.length + sueltos.length} nombre={nombre} />
      <Mensaje estado={estado} />
    </form>
  );
}
