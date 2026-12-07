"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import { TIPOS_CLIENTE, linkMapa, type PasajeroAgenda, type TipoCliente } from "@/lib/agenda";
import Etiqueta from "@/components/ui/Etiqueta";
import { alternarPasajero } from "../actions";

/** Lista de pasajeros del cliente, con buscador. */
export default function ListaPasajeros({
  pasajeros,
  sedes,
  tipo,
}: {
  pasajeros: PasajeroAgenda[];
  sedes: Record<string, string>;
  tipo: TipoCliente;
}) {
  const t = TIPOS_CLIENTE[tipo];
  const [q, setQ] = useState("");
  const [verInactivos, setVerInactivos] = useState(false);
  const lista = useMemo(() => {
    const b = q.trim().toLowerCase();
    return pasajeros.filter(
      (p) =>
        (verInactivos || p.activo) &&
        (!b ||
          p.nombre.toLowerCase().includes(b) ||
          (p.cedula || "").toLowerCase().includes(b) ||
          (p.sede_id && (sedes[p.sede_id] || "").toLowerCase().includes(b)) ||
          (p.turno || "").toLowerCase().includes(b))
    );
  }, [q, verInactivos, pasajeros, sedes]);
  const inactivos = pasajeros.filter((p) => !p.activo).length;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <label className="relative min-w-[220px] flex-1">
          <span className="sr-only">Buscar pasajero</span>
          <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-tenue" />
          <input
            className="field pl-10"
            placeholder={`Buscar por nombre, cédula${t.pideSede ? `, ${t.sede.toLowerCase()}` : ""}…`}
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </label>
        {inactivos > 0 ? (
          <button type="button" onClick={() => setVerInactivos((v) => !v)} className={verInactivos ? "chip-on" : "chip"}>
            Ver inactivos ({inactivos})
          </button>
        ) : null}
      </div>
      <ul className="card divide-y divide-linea p-0">
        {lista.map((p) => {
          const mapa = t.pideDireccion ? linkMapa(p.ubicacion, p.direccion) : null;
          const detalle = [
            p.cedula ? `CI ${p.cedula}` : null,
            p.telefono,
            t.pideSede && p.sede_id ? sedes[p.sede_id] : null,
            t.pideTurno ? p.turno : null,
            t.pideDireccion ? p.direccion : null,
          ].filter(Boolean);
          return (
            <li key={p.id} className={`flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 ${p.activo ? "" : "opacity-60"}`}>
              <div className="min-w-[220px] flex-1">
                <p className="font-extrabold">
                  {p.nombre} {!p.activo ? <Etiqueta>Inactivo</Etiqueta> : null}
                </p>
                <p className="text-sm font-semibold text-suave">
                  {detalle.join(" · ") || "Sin datos"}
                  {mapa ? (
                    <>
                      {" · "}
                      <a href={mapa} target="_blank" rel="noopener" className="font-bold text-brand-dark underline">
                        Mapa
                      </a>
                    </>
                  ) : null}
                </p>
              </div>
              <Link href={`/agenda/pasajeros/${p.id}`} className="btn-chico">
                Editar
              </Link>
              <form action={alternarPasajero}>
                <input type="hidden" name="id" value={p.id} />
                <input type="hidden" name="activo" value={String(p.activo)} />
                <button className="btn-chico">{p.activo ? "Desactivar" : "Activar"}</button>
              </form>
            </li>
          );
        })}
        {lista.length === 0 ? (
          <li className="px-4 py-6 text-center text-sm font-semibold text-tenue">
            {pasajeros.length === 0 ? "Todavía no hay pasajeros cargados." : "Ningún pasajero coincide con la búsqueda."}
          </li>
        ) : null}
      </ul>
    </div>
  );
}
