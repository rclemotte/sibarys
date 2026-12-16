import { Database, MapPin } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { agruparEmpresas, normalizar, DOMICILIO, type Lugar } from "@/lib/viajes";
import Encabezado from "@/components/ui/Encabezado";
import Etiqueta from "@/components/ui/Etiqueta";
import Aviso from "@/components/ui/Aviso";
import AgendaNav from "../AgendaNav";
import LugarForm from "./LugarForm";
import { alternarLugar } from "./actions";

export const dynamic = "force-dynamic";

export default async function LugaresPage() {
  const supabase = createClient();
  const { data, error } = await supabase.from("agenda_lugares").select("*").order("nombre");
  const lugares = (data || []) as Lugar[];

  // Sugeridos: lo que más se escribió en desde/hasta de los traslados (agrupando variantes)
  const textos = new Map<string, number>();
  for (let i = 0; i < 3000 && !error; i += 1000) {
    const { data: vs } = await supabase.from("agenda_viajes").select("desde, hasta").order("fecha", { ascending: false }).range(i, i + 999);
    for (const v of vs || []) for (const t of [v.desde, v.hasta]) if (t) textos.set(t, (textos.get(t) ?? 0) + 1);
    if (!vs || vs.length < 1000) break;
  }
  const existentes = new Set(lugares.map((l) => normalizar(l.nombre)));
  const sugeridos = agruparEmpresas(Array.from(textos, ([texto, n]) => ({ texto, n })))
    .filter((g) => g.viajes >= 5 && normalizar(g.nombre) !== DOMICILIO && !existentes.has(normalizar(g.nombre)) && !/^\d|PARADAS?$/.test(g.nombre))
    .slice(0, 24);

  return (
    <div className="space-y-5">
      <Encabezado titulo="Lugares" subtitulo="Agenda · lugares fijos para desde y hasta" />
      <AgendaNav />
      {error ? (
        <Aviso tono="alerta" icono={<Database size={20} />} titulo="Falta preparar la base de datos">
          Hay que correr <b>migracion_agenda_04_lugares.sql</b> en Supabase.
        </Aviso>
      ) : null}

      <section className="card">
        <h2 className="mb-1 flex items-center gap-2 font-display text-lg font-extrabold">
          <MapPin size={20} className="text-brand" /> Nuevo lugar
        </h2>
        <p className="mb-3 text-sm font-semibold text-suave">
          Cada lugar se escribe una sola vez y se elige de la lista al cargar un traslado. Con la ubicación de Maps, el conductor recibe el link.
          &quot;DOMICILIO&quot; no hace falta cargarlo: usa la dirección de cada pasajero.
        </p>
        <LugarForm />
      </section>

      {lugares.length ? (
        <section className="space-y-2">
          <h2 className="px-1 font-display text-lg font-extrabold">
            Lugares <span className="text-tenue">· {lugares.length}</span>
          </h2>
          <ul className="space-y-2">
            {lugares.map((l) => (
              <li key={l.id} className={`card ${l.activo ? "" : "opacity-60"}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-extrabold">
                      {l.nombre} {!l.activo ? <Etiqueta>Inactivo</Etiqueta> : null}
                    </p>
                    <p className="text-sm font-semibold text-suave">
                      {l.direccion ?? "Sin dirección"}
                      {l.ubicacion ? (
                        <>
                          {" · "}
                          <a href={l.ubicacion} target="_blank" rel="noopener" className="font-bold text-brand-dark underline">
                            Ver mapa
                          </a>
                        </>
                      ) : (
                        <span className="font-bold text-alerta"> · sin ubicación</span>
                      )}
                    </p>
                  </div>
                  <form action={alternarLugar}>
                    <input type="hidden" name="id" value={l.id} />
                    <input type="hidden" name="activo" value={String(l.activo)} />
                    <button className="btn-chico bg-neutro-suave text-suave">{l.activo ? "Desactivar" : "Activar"}</button>
                  </form>
                </div>
                <details className="mt-2">
                  <summary className="cursor-pointer text-sm font-bold text-brand-dark">Editar</summary>
                  <div className="mt-3">
                    <LugarForm lugar={l} />
                  </div>
                </details>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {sugeridos.length ? (
        <section className="card space-y-3">
          <div>
            <h2 className="font-display text-lg font-extrabold">Sugeridos desde los traslados cargados</h2>
            <p className="text-sm font-semibold text-suave">Lo que más se escribió en la planilla (con sus variantes). Revisá el nombre y agregá la ubicación.</p>
          </div>
          <ul className="space-y-2">
            {sugeridos.map((g) => (
              <li key={g.clave} className="rounded-2xl border border-linea p-3">
                <details>
                  <summary className="cursor-pointer">
                    <span className="font-extrabold">{g.nombre}</span>
                    <span className="text-xs font-semibold text-suave"> · {g.viajes} veces · {g.variantes.slice(0, 6).join(" · ")}</span>
                  </summary>
                  <div className="mt-3">
                    <LugarForm nombre={g.nombre} />
                  </div>
                </details>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
