import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { COMO_FUNCIONA, LISTA_TIPOS, tiposEditables } from "@/lib/agenda";
import { cargarTiposExtra } from "@/lib/tiposCliente";
import { perfilActual, tienePermiso } from "@/lib/permisos";
import Encabezado from "@/components/ui/Encabezado";
import Etiqueta from "@/components/ui/Etiqueta";
import AgendaNav from "../AgendaNav";
import TipoForm from "./TipoForm";
import { alternarTipoCliente } from "../actions";

export const dynamic = "force-dynamic";

/** Tipos de cliente: los de siempre + los que crea la oficina. */
export default async function TiposClientePage() {
  const supabase = createClient();
  const puede = tienePermiso(await perfilActual(supabase), "puede_gestionar_clientes");
  const extras = await cargarTiposExtra(supabase);
  const { data: cs } = await supabase.from("agenda_clientes").select("tipo, categoria_id");
  const editables = tiposEditables(extras);
  const cuantos = (f: (c: { tipo: string; categoria_id?: string | null }) => boolean) => {
    const n = (cs || []).filter(f).length;
    return `${n} ${n === 1 ? "cliente" : "clientes"}`;
  };

  return (
    <div className="space-y-5">
      <Encabezado titulo="Tipos de cliente" subtitulo="Agenda · cómo se clasifica cada cliente" />
      <AgendaNav />
      <Link href="/agenda/clientes" className="inline-flex items-center gap-1 text-sm font-bold text-brand-dark">
        <ChevronLeft size={16} /> Volver a clientes
      </Link>

      {puede ? (
        <section className="card space-y-3">
          <h2 className="font-display text-lg font-extrabold">Nuevo tipo</h2>
          <p className="text-sm font-semibold text-suave">
            Elegí un nombre y cómo funciona: eso define qué se le pide al cliente (plantas y turnos, domicilio, etc.). Todos
            los tipos se pueden renombrar, cambiar o desactivar cuando quieran.
          </p>
          <TipoForm />
        </section>
      ) : (
        <p className="px-1 text-sm font-semibold text-suave">Los tipos nuevos los crea el súper admin (o quien él habilite).</p>
      )}

      <section className="space-y-2">
        <h2 className="px-1 font-display text-lg font-extrabold">{editables ? "Tipos de cliente" : "Tipos creados"}</h2>
        {extras.length ? (
          <ul className="space-y-2">
            {extras.map((t) => (
              <li key={t.id} className={`card space-y-2 ${t.activo ? "" : "opacity-60"}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="flex flex-wrap items-center gap-2 font-extrabold">
                    {t.nombre}
                    <Etiqueta tono="marca">{COMO_FUNCIONA[t.base]}</Etiqueta>
                    {!t.activo ? <Etiqueta>Inactivo</Etiqueta> : null}
                  </p>
                  <span className="text-sm font-semibold text-suave">{cuantos((c) => c.categoria_id === t.id || (Boolean(t.sistema) && !c.categoria_id && c.tipo === t.base))}</span>
                </div>
                {t.descripcion ? <p className="text-sm text-suave">{t.descripcion}</p> : null}
                {puede ? (
                  <div className="flex flex-wrap items-start gap-3">
                    <details className="flex-1">
                      <summary className="cursor-pointer text-sm font-bold text-brand-dark">Editar</summary>
                      <div className="mt-2">
                        <TipoForm tipo={t} />
                      </div>
                    </details>
                    <form action={alternarTipoCliente}>
                      <input type="hidden" name="id" value={t.id} />
                      <input type="hidden" name="activo" value={t.activo ? "1" : "0"} />
                      <button className="btn-chico bg-neutro-suave text-tinta">{t.activo ? "Desactivar" : "Activar"}</button>
                    </form>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-1 text-sm text-suave">Todavía no hay tipos creados.</p>
        )}
      </section>

      {editables ? null : (
      <section className="space-y-2">
        <h2 className="px-1 font-display text-lg font-extrabold">Tipos de siempre</h2>
        <ul className="grid gap-2 sm:grid-cols-2">
          {LISTA_TIPOS.map((t) => (
            <li key={t.valor} className="card">
              <p className="flex items-center justify-between gap-2 font-extrabold">
                {t.nombre}
                <span className="text-sm font-semibold text-suave">{cuantos((c) => c.tipo === t.valor && !c.categoria_id)}</span>
              </p>
              <p className="text-sm text-suave">{t.descripcion}</p>
            </li>
          ))}
        </ul>
      </section>
      )}
    </div>
  );
}
