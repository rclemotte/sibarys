import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronRight, KeyRound } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { ADMIN_TABS } from "@/lib/adminTabs";
import { esAdminRol, perfilActual, textoRol, tienePermiso } from "@/lib/permisos";
import { gruposParaAdmin } from "@/lib/menu";
import Encabezado from "@/components/ui/Encabezado";
import LogoutButton from "@/components/LogoutButton";
import { iniciales } from "@/lib/format";
import { veCombustible } from "@/lib/guardCombustible";

export const dynamic = "force-dynamic";

/** "Más" (celular): usuario, secciones de administración y cuenta. */
export default async function MasPage() {
  const supabase = createClient();
  const yo = await perfilActual(supabase);
  if (!yo) redirect("/login");
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const nombre = (yo as any).nombre_completo || (yo as any).cedula || user?.email || "";
  const grupos = esAdminRol(yo.rol)
    ? gruposParaAdmin(ADMIN_TABS.filter((t) => !t.permiso || tienePermiso(yo, t.permiso)).map((t) => t.href), veCombustible(yo))
        // En el celular, Cargar, Historial y Reportes ya están en la barra de abajo.
        .map((g) => ({ ...g, items: g.items.filter((i) => !["/cargar", "/historial", "/reportes"].includes(i.href)) }))
        .filter((g) => g.estado === "proximamente" || g.items.length > 0)
    : [];

  return (
    <div className="space-y-5">
      <Encabezado titulo="Más" subtitulo="Tu cuenta y los módulos" />

      <div className="card flex items-center gap-4">
        <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-marca font-display text-xl font-extrabold text-tinta">
          {iniciales(nombre)}
        </span>
        <div className="min-w-0">
          <p className="truncate font-display text-lg font-extrabold">{nombre}</p>
          <p className="text-sm font-semibold text-suave">{textoRol(yo.rol)}</p>
        </div>
      </div>

      {grupos.map((g) => {
        const IconoGrupo = g.icono;
        return (
          <section key={g.clave}>
            <h2
              className={`mb-2 flex items-center gap-2 px-1 font-display text-lg font-extrabold ${
                g.estado === "proximamente" ? "text-tenue" : ""
              }`}
            >
              <IconoGrupo
                size={18}
                strokeWidth={2.6}
                className={g.estado === "proximamente" ? "text-tenue" : "text-brand"}
              />
              {g.nombre}
              {g.estado === "proximamente" ? (
                <span className="ml-1 rounded-full border border-linea px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-tenue">
                  Próximamente
                </span>
              ) : null}
            </h2>
            {g.estado === "proximamente" ? (
              <div aria-disabled="true" className="card cursor-not-allowed text-sm font-semibold text-tenue">
                Módulo en preparación. Se habilita cuando esté listo.
              </div>
            ) : (
              <ul className="card divide-y divide-linea p-0">
                {g.items.map((i) => {
                  const Icono = i.icono;
                  if (i.pronto)
                    return (
                      <li key={i.href} aria-disabled="true" className="flex items-center gap-3 px-4 py-3.5 text-tenue">
                        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-fondo">
                          <Icono size={20} strokeWidth={2.4} />
                        </span>
                        <span className="flex-1 font-extrabold">{i.label}</span>
                        <span className="text-[10px] font-extrabold uppercase tracking-wider">Próximamente</span>
                      </li>
                    );
                  return (
                    <li key={i.href}>
                      <Link href={i.href} className="flex items-center gap-3 px-4 py-3.5 transition active:bg-fondo">
                        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-suave text-brand">
                          <Icono size={20} strokeWidth={2.4} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block font-extrabold">{i.label}</span>
                          {i.texto ? <span className="block text-xs font-semibold text-suave">{i.texto}</span> : null}
                        </span>
                        <ChevronRight size={20} strokeWidth={2.4} className="text-tenue" />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        );
      })}

      <div className="space-y-3">
        {esAdminRol(yo.rol) ? (
          <Link href="/cambiar-password" className="btn-ghost w-full">
            <KeyRound size={20} strokeWidth={2.4} /> Cambiar contraseña
          </Link>
        ) : null}
        <LogoutButton variante="fila" />
      </div>
    </div>
  );
}
