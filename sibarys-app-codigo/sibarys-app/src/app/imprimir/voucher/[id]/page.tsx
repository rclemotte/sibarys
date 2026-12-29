import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { esAdminRol } from "@/lib/permisos";
import { ESTADOS, NOMBRE_SERVICIO, fechaLarga, horaCorta, normalizar, servicioDe, type Viaje } from "@/lib/viajes";
import { formatoPrecio, type Moneda } from "@/lib/tarifas";
import { numeroVoucher } from "@/lib/voucher";
import BarraVoucher from "./BarraVoucher";

export const dynamic = "force-dynamic";
export const metadata = { title: "Voucher de traslado — Sibarys" };

type ViajeV = Viaje & { voucher_nro?: number | null };

/** Voucher del traslado: se genera al agendarlo, listo para imprimir o guardar en PDF. */
export default async function VoucherPage({ params, searchParams }: { params: { id: string }; searchParams: { nuevo?: string } }) {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: yo } = await supabase.from("perfiles").select("rol").eq("id", user.id).single();
  if (!esAdminRol(yo?.rol)) redirect("/dashboard");

  const { data } = await supabase.from("agenda_viajes").select("*").eq("id", params.id).maybeSingle();
  if (!data) notFound();
  const v = data as ViajeV;

  const [{ data: vp }, { data: veh }, { data: autor }, { data: tarifas }, { data: lugs }] = await Promise.all([
    supabase.from("agenda_viaje_pasajeros").select("orden, agenda_pasajeros (nombre, telefono)").eq("viaje_id", v.id).order("orden"),
    v.vehiculo_id ? supabase.from("vehiculos").select("nombre, patente, marca, modelo").eq("id", v.vehiculo_id).maybeSingle() : Promise.resolve({ data: null }),
    v.creado_por ? supabase.from("perfiles").select("nombre_completo").eq("id", v.creado_por).maybeSingle() : Promise.resolve({ data: null }),
    v.cliente_id
      ? supabase.from("agenda_tarifas").select("origen, destino, categoria, precio, moneda").eq("cliente_id", v.cliente_id).eq("activo", true)
      : Promise.resolve({ data: [] }),
    supabase
      .from("agenda_lugares")
      .select("id, direccion")
      .in("id", [v.desde_lugar_id, v.hasta_lugar_id].filter(Boolean) as string[]),
  ]);

  const pasajeros = ((vp || []) as unknown as { agenda_pasajeros: { nombre: string; telefono: string | null } | null }[])
    .map((x) => x.agenda_pasajeros)
    .filter(Boolean) as { nombre: string; telefono: string | null }[];
  const dir = new Map((lugs || []).map((l) => [l.id, l.direccion as string | null]));

  // Tarifa: si el tarifario del cliente tiene una sola para esa ruta, se muestra.
  const n = (t: string | null | undefined) => normalizar(t ?? "");
  const deRuta = (tarifas || []).filter((t) => n(t.destino) === n(v.hasta) && (!t.origen || n(t.origen) === n(v.desde)));
  const tarifa = deRuta.length === 1 ? deRuta[0] : null;

  const fmt = new Intl.DateTimeFormat("es-PY", { timeZone: "America/Asuncion", dateStyle: "short", timeStyle: "short" });
  const fila = (k: string, val: React.ReactNode) =>
    val ? (
      <div className="grid grid-cols-[130px_1fr] gap-3 border-b border-linea py-2.5 last:border-0">
        <dt className="text-xs font-extrabold uppercase tracking-wide text-suave">{k}</dt>
        <dd className="font-bold text-tinta">{val}</dd>
      </div>
    ) : null;
  const veh2 = veh as { nombre: string; patente: string | null; marca: string | null; modelo: string | null } | null;

  return (
    <div className="min-h-screen bg-fondo px-4 py-6 print:bg-white print:p-0">
      <BarraVoucher fecha={v.fecha} cliente={v.cliente_id} nuevo={searchParams.nuevo === "1"} />

      <article
        className="mx-auto max-w-[720px] overflow-hidden rounded-[28px] bg-white shadow-suave print:rounded-none print:shadow-none"
        style={{ WebkitPrintColorAdjust: "exact", printColorAdjust: "exact" }}
      >
        <header className="flex items-center justify-between gap-4 bg-tinta px-7 py-6 text-white">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/logo-blanco.png" alt="Sibarys" className="h-14 w-auto" />
          <div className="text-right">
            <p className="text-xs font-extrabold uppercase tracking-[0.25em] text-oro">Voucher de traslado</p>
            <p className="font-display text-3xl font-extrabold">{numeroVoucher(v)}</p>
          </div>
        </header>

        <div className="space-y-5 px-7 py-6">
          <div className="flex flex-wrap items-end justify-between gap-3 border-b-2 border-oro pb-4">
            <div>
              <p className="text-xs font-extrabold uppercase tracking-wide text-suave">Fecha y hora</p>
              <p className="font-display text-2xl font-extrabold">
                {fechaLarga(v.fecha)} · {horaCorta(v.hora)}
              </p>
            </div>
            <p className="rounded-full bg-fondo px-3 py-1 text-xs font-extrabold uppercase">{ESTADOS[v.estado]?.nombre}</p>
          </div>

          <dl>
            {fila("Cliente", v.empresa)}
            {fila(
              pasajeros.length > 1 ? "Pasajeros" : "Pasajero",
              pasajeros.length ? (
                <ul className="space-y-0.5">
                  {pasajeros.map((p, i) => (
                    <li key={i}>
                      {p.nombre}
                      {p.telefono ? <span className="font-semibold text-suave"> · {p.telefono}</span> : null}
                    </li>
                  ))}
                </ul>
              ) : (
                v.pasajeros
              )
            )}
            {fila(
              "Desde",
              v.desde ? (
                <>
                  {v.desde}
                  {v.desde_lugar_id && dir.get(v.desde_lugar_id) ? <span className="block text-sm font-semibold text-suave">{dir.get(v.desde_lugar_id)}</span> : null}
                </>
              ) : null
            )}
            {fila(
              "Hasta",
              v.hasta ? (
                <>
                  {v.hasta}
                  {v.hasta_lugar_id && dir.get(v.hasta_lugar_id) ? <span className="block text-sm font-semibold text-suave">{dir.get(v.hasta_lugar_id)}</span> : null}
                </>
              ) : null
            )}
            {fila("Servicio", NOMBRE_SERVICIO[servicioDe(v)])}
            {fila("Vuelo", v.vuelo)}
            {fila("Conductor", v.conductor ?? "A asignar")}
            {fila(
              "Móvil",
              veh2 ? `${veh2.nombre}${veh2.patente ? ` · Chapa ${veh2.patente}` : ""}` : v.movil ?? "A asignar"
            )}
            {fila("Espera", v.espera)}
            {fila("Otros datos", v.notas)}
            {fila("Tarifa", tarifa ? `${formatoPrecio(Number(tarifa.precio), tarifa.moneda as Moneda)} (IVA incluido)` : null)}
          </dl>

          <div className="grid grid-cols-2 gap-8 pt-10">
            <div className="border-t border-tinta pt-2 text-center text-xs font-bold text-suave">Firma del pasajero</div>
            <div className="border-t border-tinta pt-2 text-center text-xs font-bold text-suave">Firma del conductor</div>
          </div>
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-linea bg-fondo px-7 py-4 text-xs font-semibold text-suave">
          <span>
            Emitido{(autor as { nombre_completo?: string } | null)?.nombre_completo ? ` por ${(autor as { nombre_completo: string }).nombre_completo}` : ""}
            {v.creado_en ? ` el ${fmt.format(new Date(v.creado_en))}` : ""}
          </span>
          <span>Sibarys S.A. · Reservas +595 982 896 000 · comercial@sibarys.com.py</span>
        </footer>
      </article>
    </div>
  );
}
