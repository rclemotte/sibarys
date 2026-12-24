"use client";

import { Search } from "lucide-react";
import { useEffect, useState } from "react";

const limpiar = (t: string) =>
  t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

/** Filtra en vivo las tarjetas de la lista (las que tienen data-buscar). */
export default function BuscarLista({
  total,
  placeholder = "Buscar por nombre, cédula o teléfono…",
  className = "",
}: {
  total: number;
  placeholder?: string;
  className?: string;
}) {
  const [q, setQ] = useState("");
  const [visibles, setVisibles] = useState(total);

  useEffect(() => {
    const palabras = limpiar(q).split(/\s+/).filter(Boolean);
    let n = 0;
    document.querySelectorAll<HTMLElement>("[data-buscar]").forEach((el) => {
      const texto = limpiar(el.dataset.buscar || "");
      const ok = palabras.every((p) => texto.includes(p));
      el.style.display = ok ? "" : "none";
      if (ok) n++;
    });
    setVisibles(n);
  }, [q]);

  return (
    <div className={`sticky top-0 z-10 -mx-1 bg-fondo/95 px-1 py-2 backdrop-blur ${className}`}>
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-tenue" />
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          autoComplete="off"
          placeholder={placeholder}
          className="field pl-9"
        />
      </div>
      {q ? (
        <p className="mt-1 text-xs text-tenue">
          {visibles} de {total}
        </p>
      ) : null}
    </div>
  );
}
