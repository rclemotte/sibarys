"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { sumarDias } from "@/lib/viajes";

/** Elegir el día: anterior, siguiente, hoy o cualquier fecha. */
export default function SelectorFecha({ fecha, hoy }: { fecha: string; hoy: string }) {
  const router = useRouter();
  const boton =
    "flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-linea bg-white text-tinta transition hover:bg-brand-suave";
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Link href={`/agenda/viajes?fecha=${sumarDias(fecha, -1)}`} className={boton} aria-label="Día anterior">
        <ChevronLeft size={22} strokeWidth={2.6} />
      </Link>
      <input
        type="date"
        value={fecha}
        onChange={(e) => e.target.value && router.push(`/agenda/viajes?fecha=${e.target.value}`)}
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
