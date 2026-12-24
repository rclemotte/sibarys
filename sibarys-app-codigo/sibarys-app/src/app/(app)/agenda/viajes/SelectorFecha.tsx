"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { sumarDias } from "@/lib/viajes";

/** Elegir el día: anterior, siguiente, hoy o cualquier fecha. */
export default function SelectorFecha({ fecha, hoy }: { fecha: string; hoy: string }) {
  const router = useRouter();
  // Valor local: mientras se escribe el año a mano no se navega (si no, salta a "0007").
  const [valor, setValor] = useState(fecha);
  useEffect(() => setValor(fecha), [fecha]);
  const completa = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && +v.slice(0, 4) >= 2020 && +v.slice(0, 4) <= 2035;
  const ir = (v: string) => {
    if (completa(v) && v !== fecha) router.push(`/agenda/viajes?fecha=${v}`);
  };
  const boton =
    "flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-linea bg-white text-tinta transition hover:bg-brand-suave";
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Link href={`/agenda/viajes?fecha=${sumarDias(fecha, -1)}`} className={boton} aria-label="Día anterior">
        <ChevronLeft size={22} strokeWidth={2.6} />
      </Link>
      <input
        type="date"
        value={valor}
        min="2020-01-01"
        max="2035-12-31"
        onChange={(e) => {
          setValor(e.target.value);
          ir(e.target.value);
        }}
        onBlur={() => (completa(valor) ? ir(valor) : setValor(fecha))}
        onKeyDown={(e) => e.key === "Enter" && ir(valor)}
        className="min-h-[44px] rounded-2xl border border-linea bg-white px-3 font-extrabold text-tinta"
        aria-label="Fecha"
      />
      <Link href={`/agenda/viajes?fecha=${sumarDias(fecha, 1)}`} className={boton} aria-label="Día siguiente">
        <ChevronRight size={22} strokeWidth={2.6} />
      </Link>
      {fecha !== hoy ? (
        <Link href={`/agenda/viajes?fecha=${hoy}`} className="btn-chico bg-marca text-tinta">
          Hoy
        </Link>
      ) : null}
    </div>
  );
}
