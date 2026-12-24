"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart3, ChevronDown, ClipboardList, Fuel, House, type LucideIcon } from "lucide-react";
import { gruposParaAdmin, type GrupoMenu } from "@/lib/menu";

function Item({
  href,
  label,
  Icono,
  activo,
  chico = false,
}: {
  href: string;
  label: string;
  Icono: LucideIcon;
  activo: boolean;
  chico?: boolean;
}) {
  return (
    <Link
      href={href}
      aria-current={activo ? "page" : undefined}
      className={`flex items-center gap-3 rounded-2xl transition ${
        chico ? "px-3 py-2 text-sm" : "px-3 py-2.5 text-[15px]"
      } font-extrabold ${
        activo ? "bg-marca text-tinta shadow-boton" : "text-white/70 hover:bg-white/5 hover:text-white"
      }`}
    >
      <Icono size={chico ? 18 : 20} strokeWidth={2.4} />
      {label}
    </Link>
  );
}

function Grupo({
  grupo,
  abierto,
  alternar,
  es,
  p,
}: {
  grupo: GrupoMenu;
  abierto: boolean;
  alternar: () => void;
  es: (h: string) => boolean;
  p: string;
}) {
  const Icono = grupo.icono;
  if (grupo.estado === "proximamente") {
    return (
      <div
        aria-disabled="true"
        title="Módulo en preparación"
        className="flex cursor-not-allowed items-center gap-3 rounded-2xl px-3 py-2.5 text-[15px] font-extrabold text-white/30"
      >
        <Icono size={20} strokeWidth={2.4} />
        <span className="flex-1">{grupo.nombre}</span>
        <span className="rounded-full border border-white/15 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-white/40">
          Próximamente
        </span>
      </div>
    );
  }
  return (
    <div>
      <button
        type="button"
        onClick={alternar}
        aria-expanded={abierto}
        className="flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-[15px] font-extrabold text-white/80 transition hover:bg-white/5 hover:text-white"
      >
        <Icono size={20} strokeWidth={2.4} />
        <span className="flex-1 text-left">{grupo.nombre}</span>
        <ChevronDown size={18} strokeWidth={2.4} className={`transition ${abierto ? "rotate-180" : ""}`} />
      </button>
      {abierto ? (
        <div className="ml-4 mt-0.5 space-y-0.5 border-l border-white/10 pl-2">
          {grupo.items.map((i, idx) => (
            <div key={i.href}>
              {grupo.clave === "combustible" && i.admin && !grupo.items[idx - 1]?.admin ? (
                <p className="px-3 pb-1 pt-3 text-[11px] font-extrabold uppercase tracking-widest text-white/35">
                  Configuración
                </p>
              ) : null}
              {i.pronto ? (
                <span
                  aria-disabled="true"
                  title="Disponible próximamente"
                  className="flex cursor-not-allowed items-center gap-3 rounded-2xl px-3 py-2 text-sm font-extrabold text-white/30"
                >
                  <i.icono size={18} strokeWidth={2.4} />
                  {i.label}
                </span>
              ) : (
                <Item
                  href={i.href}
                  label={i.label}
                  Icono={i.icono}
                  activo={i.hijos ? false : es(i.href)}
                  chico
                />
              )}
              {i.hijos ? (
                <div className="ml-4 space-y-0.5 border-l border-white/10 pl-2">
                  {i.hijos.map((h) => (
                    <Item
                      key={h.href}
                      href={h.href}
                      label={h.label}
                      Icono={h.icono}
                      activo={h.href === "/reportes" ? p === "/reportes" : es(h.href)}
                      chico
                    />
                  ))}
                </div>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** Barra lateral fija (computadora). */
export default function Sidebar({
  esAdmin,
  adminHrefs,
  combustible = true,
  nombre,
  rol,
  iniciales,
  salir,
}: {
  esAdmin: boolean;
  adminHrefs: string[];
  combustible?: boolean;
  nombre: string;
  rol: string;
  iniciales: string;
  salir: React.ReactNode;
}) {
  const p = usePathname();
  const es = (h: string) => p === h || p.startsWith(h + "/");
  const grupos = esAdmin ? gruposParaAdmin(adminHrefs, combustible) : [];

  // Abierto al entrar: el módulo de la pantalla actual (o Combustible).
  const [abiertos, setAbiertos] = useState<Set<string>>(() => {
    const actual = grupos.find(
      (g) => g.estado === "activo" && g.items.some((i) => es(i.href) || i.hijos?.some((h) => es(h.href)))
    );
    return new Set([actual?.clave ?? (combustible ? "combustible" : "agenda")]);
  });
  const alternar = (clave: string) =>
    setAbiertos((prev) => {
      const s = new Set(prev);
      if (s.has(clave)) s.delete(clave);
      else s.add(clave);
      return s;
    });

  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-72 flex-col bg-tinta px-4 py-6 lg:flex">
      <Link href="/dashboard" className="mb-8 flex flex-col items-start gap-2 px-2">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/logo-blanco.png" alt="Sibarys" className="h-16 w-auto" />
        <span className="text-xs font-extrabold uppercase tracking-[0.3em] text-oro">Sibarys Digital</span>
      </Link>
      <nav aria-label="Navegación principal" className="sin-barra flex-1 space-y-1 overflow-y-auto">
        <Item href="/dashboard" label="Inicio" Icono={House} activo={es("/dashboard")} />
        {esAdmin ? (
          <div className="space-y-1 pt-2">
            {grupos.map((g) => (
              <Grupo
                key={g.clave}
                grupo={g}
                abierto={abiertos.has(g.clave)}
                alternar={() => alternar(g.clave)}
                es={es}
                p={p}
              />
            ))}
          </div>
        ) : (
          <>
            <Item href="/cargar" label="Cargar combustible" Icono={Fuel} activo={es("/cargar")} />
            <Item href="/historial" label="Historial" Icono={ClipboardList} activo={es("/historial")} />
            <Item href="/reportes" label="Reportes" Icono={BarChart3} activo={es("/reportes")} />
          </>
        )}
      </nav>
      <div className="mt-4 flex items-center gap-3 rounded-2xl bg-white/5 p-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-oro font-display text-base font-extrabold text-tinta">
          {iniciales}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-extrabold text-white">{nombre}</p>
          <p className="text-xs font-semibold text-white/50">{rol}</p>
        </div>
        {salir}
      </div>
    </aside>
  );
}
