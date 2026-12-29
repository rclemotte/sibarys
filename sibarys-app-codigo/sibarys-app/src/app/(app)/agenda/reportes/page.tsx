import Link from "next/link";
import { AlertTriangle, BarChart3 } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { ESTADOS, esFecha, horaCorta, hoyPy, sumarDias, NOMBRE_SERVICIO, servicioDe } from "@/lib/viajes";
import { cruces, porCliente, porConductor, porDia, porMovil, type ViajeRep } from "@/lib/reportesAgenda";
import Encabezado from "@/components/ui/Encabezado";
import Kpi from "@/components/ui/Kpi";
import Vacio from "@/components/ui/Vacio";
import Etiqueta from "@/components/ui/Etiqueta";
import AgendaNav from "../AgendaNav";
import DescargarExcel, { type Hoja } from "./DescargarExcel";

export const dynamic = "force-dynamic";

const VISTAS = [
  { valor: "clientes", nombre: "Por cliente" },
  { valor: "conductores", nombre: "Por conductor" },
  { valor: "moviles", nombre: "Por móvil" },
  { valor: "control", nombre: "Control" },
] as const;
type Vista = (typeof VISTAS)[number]["valor"];

const num = (n: number) => n.toLocaleString("es-PY");
const fechaCorta = (f: string) => `${f.slice(8, 10)}/${f.slice(5, 7)}/${f.slice(0, 4)}`;

function rangos(hoy: string) {
  const inicioMes = `${hoy.slice(0, 8)}01`;
  const finMesPasado = sumarDias(inicioMes, -1);
  return [
    { nombre: "Este mes", desde: inicioMes, hasta: hoy },
    { nombre: "Mes pasado", desde: `${finMesPasado.slice(0, 8)}01`, hasta: finMesPasado },
    { nombre: "Últimos 7 días", desde: sumarDias(hoy, -6), hasta: hoy },
    { nombre: "Este año", desde: `${hoy.slice(0, 4)}-01-01`, hasta: hoy },
  ];
}

export default async function ReportesAgendaPage({
  searchParams,
}: {
  searchParams: { desde?: string; hasta?: string; vista?: string };
}) {
  const hoy = hoyPy();
  const desde = esFecha(searchParams.desde) ? searchParams.desde : `${hoy.slice(0, 8)}01`;
  const hasta = esFecha(searchParams.hasta) && searchParams.hasta >= desde ? searchParams.hasta : hoy;
  const vista: Vista = (VISTAS.find((v) => v.valor === searchParams.vista)?.valor ?? "clientes") as Vista;
  const supabase = createClient();

  // Viajes del rango (de a 1000)
  const viajes: ViajeRep[] = [];
  for (let i = 0; ; i += 1000) {
    const { data, error } = await supabase
      .from("agenda_viajes")
      .select("id, fecha, hora, cliente_id, empresa, conductor, movil, vehiculo_id, pasajeros, desde, hasta, estado")
      .gte("fecha", desde)
      .lte("fecha", hasta)
      .order("fecha")
      .order("id")
      .range(i, i + 999);
    if (error) break;
    viajes.push(...((data || []) as ViajeRep[]));
    if (!data || data.length < 1000) break;
  }
  const { data: cs } = await supabase.from("agenda_clientes").select("id, nombre");
  const clientes = new Map((cs || []).map((c) => [c.id as string, c.nombre as string]));

  // Combustible de los vehículos vinculados, en el mismo rango
  const combustible = new Map<string, { litros: number; gasto: number }>();
  if (vista === "moviles") {
    for (let i = 0; ; i += 1000) {
      const { data } = await supabase
        .from("cargas")
        .select("vehiculo_id, litros, costo_total")
        .gte("registrado_en", `${desde}T00:00:00-03:00`)
        .lte("registrado_en", `${hasta}T23:59:59-03:00`)
        .order("id")
        .range(i, i + 999);
      for (const c of data || []) {
        const x = combustible.get(c.vehiculo_id) ?? { litros: 0, gasto: 0 };
        x.litros += Number(c.litros) || 0;
        x.gasto += Number(c.costo_total) || 0;
        combustible.set(c.vehiculo_id, x);
      }
      if (!data || data.length < 1000) break;
    }
  }

  const total = viajes.length;
  const cancelados = viajes.filter((v) => v.estado === "cancelado").length;
  const finalizados = viajes.filter((v) => v.estado === "finalizado").length;
  const filasCli = porCliente(viajes, clientes);
  const filasCond = porConductor(viajes, clientes);
  const dias = porDia(viajes);
  const maxDia = Math.max(1, ...dias.map((d) => d.viajes));

  const link = (extra: Record<string, string>) => `/agenda/reportes?${new URLSearchParams({ desde, hasta, vista, ...extra })}`;
  const archivo = `sibarys-agenda-${vista}-${desde}-al-${hasta}.xlsx`;
  const detalle = viajes.map((v) => ({
    Fecha: fechaCorta(v.fecha),
    Hora: horaCorta(v.hora),
    Cliente: (v.cliente_id && clientes.get(v.cliente_id)) || v.empresa || "",
    Conductor: v.conductor ?? "",
    Móvil: v.movil ?? "",
    Pasajeros: v.pasajeros ?? "",
    Desde: v.desde ?? "",
    Hasta: v.hasta ?? "",
    Vuelo: (v as { vuelo?: string | null }).vuelo ?? "",
    Servicio: NOMBRE_SERVICIO[servicioDe(v as { servicio?: string | null; tramo_id?: string | null })],
    Estado: ESTADOS[v.estado].nombre,
  }));

  let hojas: Hoja[] = [];
  let contenido: React.ReactNode = null;

  if (vista === "clientes") {
    hojas = [
      {
        nombre: "Por cliente",
        filas: filasCli.map((f) => ({ Cliente: f.nombre, Total: f.viajes, Finalizados: f.finalizados, Cancelados: f.cancelados, "Otros estados": f.otros, "Días con traslados": f.dias, "% cancelados": f.pctCancel })),
      },
      { nombre: "Detalle de traslados", filas: detalle },
    ];
    contenido = (
      <Tabla
        cols={["Cliente", "Total", "Finalizados", "Cancelados", "Otros", "Días", "% cancel."]}
        filas={filasCli.map((f) => [
          <span key="n" className="font-extrabold">
            {f.nombre} {!f.vinculado ? <span className="text-xs font-bold text-tenue">(sin vincular)</span> : null}
          </span>,
          num(f.viajes),
          num(f.finalizados),
          num(f.cancelados),
          num(f.otros),
          num(f.dias),
          `${String(f.pctCancel).replace(".", ",")}%`,
        ])}
      />
    );
  } else if (vista === "conductores") {
    hojas = [
      {
        nombre: "Por conductor",
        filas: filasCond.map((f) => ({ Conductor: f.nombre, Traslados: f.viajes, Finalizados: f.finalizados, Cancelados: f.cancelados, "Días trabajados": f.dias, "Traslados por día": f.porDia, "Primer horario": f.primera, "Último horario": f.ultima, "Clientes principales": f.clientes })),
      },
      { nombre: "Detalle de traslados", filas: detalle.filter((d) => d.Conductor) },
    ];
    contenido = (
      <Tabla
        cols={["Conductor", "Traslados", "Días", "Por día", "Primer horario", "Último", "Clientes principales"]}
        filas={filasCond.map((f) => [
          <span key="n" className="font-extrabold">{f.nombre}</span>,
          num(f.viajes),
          num(f.dias),
          String(f.porDia).replace(".", ","),
          f.primera,
          f.ultima,
          <span key="c" className="text-xs font-semibold text-suave">{f.clientes}</span>,
        ])}
      />
    );
  } else if (vista === "moviles") {
    const filas = porMovil(viajes, combustible);
    hojas = [
      {
        nombre: "Por móvil",
        filas: filas.map((f) => ({ Móvil: f.nombre, Traslados: f.viajes, "Días de uso": f.dias, Conductores: f.conductores, "Litros cargados": f.litros ?? "", "Gasto en combustible": f.gasto ?? "" })),
      },
      { nombre: "Detalle de traslados", filas: detalle.filter((d) => d.Móvil) },
    ];
    contenido = (
      <>
        <Tabla
          cols={["Móvil", "Traslados", "Días de uso", "Conductores", "Litros", "Gasto combustible"]}
          filas={filas.map((f) => [
            <span key="n" className="font-extrabold">
              {f.nombre} {!f.vehiculoId ? <span className="text-xs font-bold text-tenue">(sin vincular)</span> : null}
            </span>,
            num(f.viajes),
            num(f.dias),
            num(f.conductores),
            f.litros === null ? "—" : num(Math.round(f.litros)),
            f.gasto === null ? "—" : `₲ ${num(Math.round(f.gasto))}`,
          ])}
        />
        <p className="px-1 text-xs font-semibold text-suave">
          Litros y gasto salen de las cargas de combustible del mismo período, solo para los móviles vinculados a un vehículo de la app.
        </p>
      </>
    );
  } else {
    const sinAsignar = viajes.filter((v) => v.estado === "pendiente");
    const cs2 = cruces(viajes);
    const cancel = filasCli.filter((f) => f.cancelados).sort((a, b) => b.cancelados - a.cancelados);
    hojas = [
      { nombre: "Sin asignar", filas: detalle.filter((d) => d.Estado === ESTADOS.pendiente.nombre) },
      { nombre: "Cruces", filas: cs2.map((c) => ({ Fecha: fechaCorta(c.fecha), Tipo: c.tipo, Quién: c.quien, "Traslado 1": c.a, "Traslado 2": c.b })) },
      { nombre: "Cancelados por cliente", filas: cancel.map((f) => ({ Cliente: f.nombre, Cancelados: f.cancelados, "De un total de": f.viajes, "%": f.pctCancel })) },
    ];
    contenido = (
      <div className="space-y-5">
        <section className="space-y-2">
          <h2 className="px-1 font-display text-lg font-extrabold">
            Sin asignar <span className="text-tenue">· {num(sinAsignar.length)}</span>
          </h2>
          {sinAsignar.length ? (
            <Tabla
              cols={["Fecha", "Hora", "Cliente", "Pasajeros", "Desde", "Hasta"]}
              filas={sinAsignar.slice(0, 100).map((v) => [
                <Link key="f" href={`/agenda/viajes/${v.id}`} className="font-extrabold hover:text-brand">{fechaCorta(v.fecha)}</Link>,
                horaCorta(v.hora),
                (v.cliente_id && clientes.get(v.cliente_id)) || v.empresa || "—",
                <span key="p" className="text-xs">{v.pasajeros ?? "—"}</span>,
                v.desde ?? "—",
                v.hasta ?? "—",
              ])}
            />
          ) : (
            <p className="px-1 text-sm font-semibold text-ok">Todos los traslados tienen conductor o móvil.</p>
          )}
        </section>
        <section className="space-y-2">
          <h2 className="px-1 font-display text-lg font-extrabold">
            Cruces de conductor o móvil <span className="text-tenue">· {num(cs2.length)}</span>
          </h2>
          {cs2.length ? (
            <Tabla
              cols={["Fecha", "", "Quién", "Traslado 1", "Traslado 2"]}
              filas={cs2.slice(0, 100).map((c) => [
                <Link key="f" href={`/agenda/viajes?fecha=${c.fecha}`} className="font-extrabold hover:text-brand">{fechaCorta(c.fecha)}</Link>,
                <AlertTriangle key="i" size={16} className="text-error" />,
                <span key="q" className="font-bold">{c.quien} <span className="text-xs text-suave">({c.tipo})</span></span>,
                <span key="a" className="text-xs">{c.a}</span>,
                <span key="b" className="text-xs">{c.b}</span>,
              ])}
            />
          ) : (
            <p className="px-1 text-sm font-semibold text-ok">Sin cruces en este período.</p>
          )}
        </section>
        <section className="space-y-2">
          <h2 className="px-1 font-display text-lg font-extrabold">Cancelados por cliente</h2>
          {cancel.length ? (
            <Tabla
              cols={["Cliente", "Cancelados", "De un total de", "%"]}
              filas={cancel.map((f) => [<span key="n" className="font-extrabold">{f.nombre}</span>, num(f.cancelados), num(f.viajes), `${String(f.pctCancel).replace(".", ",")}%`])}
            />
          ) : (
            <p className="px-1 text-sm font-semibold text-ok">No hubo cancelaciones.</p>
          )}
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <Encabezado titulo="Reportes" subtitulo={`Agenda · del ${fechaCorta(desde)} al ${fechaCorta(hasta)}`} />
      <AgendaNav />

      <form action="/agenda/reportes" className="card flex flex-wrap items-end gap-3">
        <input type="hidden" name="vista" value={vista} />
        <label className="block">
          <span className="label">Desde</span>
          <input type="date" name="desde" defaultValue={desde} className="field" />
        </label>
        <label className="block">
          <span className="label">Hasta</span>
          <input type="date" name="hasta" defaultValue={hasta} className="field" />
        </label>
        <button className="btn-primary">Ver</button>
        <div className="flex w-full flex-wrap gap-2">
          {rangos(hoy).map((r) => (
            <Link
              key={r.nombre}
              href={link({ desde: r.desde, hasta: r.hasta })}
              className={r.desde === desde && r.hasta === hasta ? "chip-on" : "chip"}
            >
              {r.nombre}
            </Link>
          ))}
        </div>
      </form>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi etiqueta="Traslados (sin cancelados)" valor={num(total - cancelados)} />
        <Kpi etiqueta="Finalizados" valor={num(finalizados)} punto="bg-ok" />
        <Kpi etiqueta="Cancelados" valor={`${num(cancelados)} · ${total ? Math.round((cancelados / total) * 100) : 0}%`} punto="bg-neutro" />
        <Kpi etiqueta="Clientes · conductores" valor={`${filasCli.length} · ${filasCond.length}`} />
      </div>

      {dias.length > 1 ? (
        <section className="card">
          <p className="mb-3 text-sm font-extrabold text-suave">Traslados por día</p>
          <div className="flex h-28 items-end gap-[2px]">
            {dias.map((d) => (
              <div
                key={d.fecha}
                title={`${fechaCorta(d.fecha)}: ${d.viajes} traslados${d.cancelados ? ` · ${d.cancelados} cancelados` : ""}`}
                className="min-w-[2px] flex-1 rounded-t bg-marca"
                style={{ height: `${Math.max(3, (d.viajes / maxDia) * 100)}%` }}
              />
            ))}
          </div>
          <div className="mt-1 flex justify-between text-xs font-bold text-tenue">
            <span>{fechaCorta(dias[0].fecha)}</span>
            <span>máx. {maxDia} traslados/día</span>
            <span>{fechaCorta(dias[dias.length - 1].fecha)}</span>
          </div>
        </section>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="sin-barra -mx-4 flex gap-2 overflow-x-auto px-4 py-1 lg:mx-0 lg:px-0">
          {VISTAS.map((v) => (
            <Link key={v.valor} href={link({ vista: v.valor })} className={vista === v.valor ? "chip-on" : "chip"}>
              {v.nombre}
            </Link>
          ))}
        </div>
        {total ? <DescargarExcel archivo={archivo} hojas={hojas} /> : null}
      </div>

      {total ? contenido : <Vacio icono={<BarChart3 size={26} />} titulo="No hay traslados en ese período" />}
      {vista !== "control" && total ? (
        <p className="px-1 text-xs font-semibold text-suave">
          <Etiqueta>Sin vincular</Etiqueta> = escrito en la planilla pero sin cliente o vehículo de la app. Se arregla uniendo o creando el cliente.
        </p>
      ) : null}
    </div>
  );
}

function Tabla({ cols, filas }: { cols: string[]; filas: React.ReactNode[][] }) {
  return (
    <div className="overflow-x-auto rounded-tarjeta bg-white shadow-suave">
      <table className="w-full min-w-[640px] text-left text-sm">
        <thead className="border-b border-linea text-xs font-extrabold uppercase tracking-wide text-suave">
          <tr>
            {cols.map((c, i) => (
              <th key={i} className={`px-3 py-3 ${i > 0 && i < 7 ? "" : ""}`}>
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {filas.map((f, i) => (
            <tr key={i} className="border-b border-linea/70 align-top last:border-0">
              {f.map((c, j) => (
                <td key={j} className="px-3 py-2.5">
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
