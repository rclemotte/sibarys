"use client";

import Link from "next/link";
import { ArrowLeft, Plus, Printer } from "lucide-react";

/** Acciones del voucher (no salen en la impresión). */
export default function BarraVoucher({ fecha, cliente, nuevo }: { fecha: string; cliente: string | null; nuevo: boolean }) {
  return (
    <div className="mx-auto mb-4 max-w-[720px] space-y-3 print:hidden">
      {nuevo ? (
        <p className="rounded-2xl bg-ok-suave px-4 py-3 text-sm font-extrabold text-ok">
          ✓ Traslado agendado. Ya tiene su voucher.
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => window.print()} className="btn-primary">
          <Printer size={18} /> Imprimir / Guardar PDF
        </button>
        <Link href={`/agenda/viajes?fecha=${fecha}`} className="btn-ghost">
          <ArrowLeft size={18} /> Volver a la agenda
        </Link>
        <Link
          href={`/agenda/viajes/nuevo?${new URLSearchParams({ fecha, ...(cliente ? { cliente } : {}) })}`}
          className="btn-ghost"
        >
          <Plus size={18} /> Cargar otro traslado
        </Link>
      </div>
      <p className="text-xs font-semibold text-suave">Para guardarlo como PDF, en la ventana de impresión elegí &quot;Guardar como PDF&quot;.</p>
    </div>
  );
}
