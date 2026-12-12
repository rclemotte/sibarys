"use client";

import { useMemo, useState } from "react";
import { useFormState, useFormStatus } from "react-dom";
import Link from "next/link";
import { MapPin, UserPlus, X } from "lucide-react";
import { DOMICILIO, type Viaje } from "@/lib/viajes";
import { crearLugar, crearPasajeroRapido, guardarViaje, type Estado } from "./actions";
import Combo, { type Opcion } from "../Combo";
import type { DatosForm } from "./sugerencias";

function Botones({ nuevo }: { nuevo: boolean }) {
  const { pending } = useFormStatus();
  return (
    <div className="flex flex-wrap gap-2">
      <button type="submit" className="btn-primary" disabled={pending}>
        {pending ? "Guardando…" : nuevo ? "Guardar traslado" : "Guardar cambios"}
      </button>
      {nuevo ? (
        <button type="submit" name="seguir" value="1" className="btn-ghost" disabled={pending}>
          Guardar y cargar otro
        </button>
      ) : null}
    </div>
  );
}

type Pax = { id: string; nombre: string; detalle: string | null };

/** Alta o edición de un traslado: todo se elige de listas fijas. */
export default function ViajeForm({
  viaje,
  fecha,
  clienteInicial,
  paxIniciales = [],
  datos,
}: {
  viaje?: Viaje;
  fecha: string;
  clienteInicial?: string;
  paxIniciales?: string[];
  datos: DatosForm;
}) {
  const [estado, accion] = useFormState<Estado, FormData>(guardarViaje, {});
  const [cliente, setCliente] = useState(viaje?.cliente_id ?? clienteInicial ?? "");
  const [pax, setPax] = useState<string[]>(paxIniciales);
  const [extrasPax, setExtrasPax] = useState<(Pax & { cliente_id: string })[]>([]);
  const [lugares, setLugares] = useState(datos.lugares);
  const inicioLugar = (lugarId: string | null | undefined, texto: string | null | undefined) =>
    lugarId ? `lugar:${lugarId}` : texto === DOMICILIO ? DOMICILIO : "";
  const [desde, setDesde] = useState(inicioLugar(viaje?.desde_lugar_id, viaje?.desde));
  const [hasta, setHasta] = useState(inicioLugar(viaje?.hasta_lugar_id, viaje?.hasta));
  const [chofer, setChofer] = useState(viaje?.chofer_id ?? "");
  const [movil, setMovil] = useState(viaje?.vehiculo_id ?? "");
  const [altaPax, setAltaPax] = useState<{ nombre: string } | null>(null);
  const [altaLugar, setAltaLugar] = useState<{ nombre: string; para: "desde" | "hasta" } | null>(null);
  const [errorAlta, setErrorAlta] = useState<string | null>(null);

  const delCliente = useMemo(
    () => [...datos.pasajeros, ...extrasPax].filter((p) => p.cliente_id === cliente),
    [datos.pasajeros, extrasPax, cliente]
  );
  const opcLugares: Opcion[] = [
    { valor: DOMICILIO, texto: "DOMICILIO", detalle: "La casa de cada pasajero (dirección de su ficha)" },
    ...lugares.map((l) => ({ valor: `lugar:${l.id}`, texto: l.nombre, detalle: l.detalle })),
  ];
  const tipoCliente = datos.clientes.find((c) => c.id === cliente)?.tipo;

  async function guardarAltaPax(f: HTMLFormElement) {
    const g = (n: string) => (f.elements.namedItem(n) as HTMLInputElement).value;
    const r = await crearPasajeroRapido(cliente, g("a_nombre"), g("a_apellido"), g("a_tel"), g("a_dir"), g("a_ubi"));
    if (r.error) return setErrorAlta(r.error);
    setExtrasPax((x) => [...x, { id: r.id!, nombre: r.nombre!, detalle: r.detalle ?? null, cliente_id: cliente }]);
    setPax((p) => (p.includes(r.id!) ? p : [...p, r.id!]));
    setAltaPax(null);
    setErrorAlta(null);
  }
  async function guardarAltaLugar(f: HTMLFormElement) {
    const g = (n: string) => (f.elements.namedItem(n) as HTMLInputElement).value;
    const r = await crearLugar(g("l_nombre"), g("l_dir"), g("l_ubi"));
    if (r.error) return setErrorAlta(r.error);
    setLugares((ls) => (ls.some((l) => l.id === r.id) ? ls : [...ls, { id: r.id!, nombre: r.nombre!, detalle: r.detalle ?? null }]));
    (altaLugar?.para === "desde" ? setDesde : setHasta)(`lugar:${r.id}`);
    setAltaLugar(null);
    setErrorAlta(null);
  }

  return (
    <>
      <form action={accion} className="card space-y-4">
        {viaje ? <input type="hidden" name="id" value={viaje.id} /> : null}
        {pax.map((id) => (
          <input key={id} type="hidden" name="pasajero_id" value={id} />
        ))}

        <div className="grid gap-3 sm:grid-cols-[1fr_1fr_2fr]">
          <label className="block">
            <span className="label">Fecha</span>
            <input type="date" name="fecha" className="field" defaultValue={viaje?.fecha ?? fecha} required />
          </label>
          <label className="block">
            <span className="label">Hora</span>
            <input type="time" name="hora" className="field" defaultValue={viaje?.hora?.slice(0, 5) ?? ""} required />
          </label>
          <div>
            <span className="label">Cliente</span>
            <Combo
              nombre="cliente_id"
              opciones={datos.clientes.map((c) => ({ valor: c.id, texto: c.nombre }))}
              valor={cliente}
              alCambiar={(v) => {
                setCliente(v);
                setPax([]);
              }}
              placeholder="Elegí el cliente…"
              requerido
              antes={viaje && !viaje.cliente_id ? viaje.empresa : null}
              vacio="No está. Hay que darlo de alta en Clientes."
            />
            <Link href="/agenda/clientes" className="mt-1 inline-block text-xs font-bold text-brand-dark underline">
              ¿No está? Dar de alta el cliente
            </Link>
          </div>
        </div>

        <div>
          <span className="label">Pasajeros</span>
          {pax.length ? (
            <ul className="mb-2 flex flex-wrap gap-1.5">
              {pax.map((id) => {
                const p = delCliente.find((x) => x.id === id);
                return (
                  <li key={id} className="flex items-center gap-1 rounded-xl bg-brand-suave px-2.5 py-1.5 text-sm font-bold">
                    {p?.nombre ?? "Pasajero"}
                    <button type="button" aria-label="Quitar" onClick={() => setPax((x) => x.filter((y) => y !== id))}>
                      <X size={15} />
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : viaje?.pasajeros ? (
            <p className="mb-2 text-xs font-semibold text-suave">Antes: {viaje.pasajeros} — elegí los pasajeros de la lista.</p>
          ) : null}
          {cliente ? (
            <Combo
              opciones={delCliente.filter((p) => !pax.includes(p.id)).map((p) => ({ valor: p.id, texto: p.nombre, detalle: p.detalle }))}
              valor=""
              alCambiar={(v) => v && setPax((x) => [...x, v])}
              placeholder={`Agregar pasajero de ${datos.clientes.find((c) => c.id === cliente)?.nombre ?? "el cliente"}…`}
              alAgregar={(b) => setAltaPax({ nombre: b })}
              textoAgregar="Dar de alta pasajero"
              vacio="No está en la lista del cliente."
              limpiable={false}
            />
          ) : (
            <p className="rounded-2xl bg-fondo px-3 py-2.5 text-sm font-semibold text-suave">Primero elegí el cliente.</p>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <span className="label">Desde</span>
            <Combo
              nombre="desde"
              opciones={opcLugares}
              valor={desde}
              alCambiar={setDesde}
              placeholder="Elegí el lugar…"
              requerido
              antes={viaje && !desde ? viaje.desde : null}
              alAgregar={(b) => setAltaLugar({ nombre: b, para: "desde" })}
              textoAgregar="Agregar lugar"
            />
          </div>
          <div>
            <span className="label">Hasta</span>
            <Combo
              nombre="hasta"
              opciones={opcLugares}
              valor={hasta}
              alCambiar={setHasta}
              placeholder="Elegí el lugar…"
              requerido
              antes={viaje && !hasta ? viaje.hasta : null}
              alAgregar={(b) => setAltaLugar({ nombre: b, para: "hasta" })}
              textoAgregar="Agregar lugar"
            />
          </div>
        </div>
        {tipoCliente === "tripulacion" ? (
          <p className="-mt-2 text-xs font-semibold text-suave">Tripulaciones: se busca en el DOMICILIO de cada uno y se lleva al aeropuerto (o al revés).</p>
        ) : null}

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <span className="label">Conductor</span>
            <Combo
              nombre="chofer_id"
              opciones={datos.choferes.map((c) => ({ valor: c.id, texto: c.nombre, detalle: c.detalle }))}
              valor={chofer}
              alCambiar={setChofer}
              placeholder="Sin asignar"
              antes={viaje && !viaje.chofer_id ? viaje.conductor : null}
            />
          </div>
          <div>
            <span className="label">Móvil</span>
            <Combo
              nombre="vehiculo_id"
              opciones={datos.vehiculos.map((v) => ({ valor: v.id, texto: v.nombre, detalle: v.detalle }))}
              valor={movil}
              alCambiar={setMovil}
              placeholder="Sin asignar"
              antes={viaje && !viaje.vehiculo_id ? viaje.movil : null}
            />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <label className="block">
            <span className="label">Espera</span>
            <input name="espera" className="field" defaultValue={viaje?.espera ?? ""} placeholder="Ej. 1 hora" />
          </label>
          <label className="block sm:col-span-2">
            <span className="label">Otros datos</span>
            <input name="notas" className="field" defaultValue={viaje?.notas ?? ""} placeholder="Vuelo, contacto, indicaciones…" />
          </label>
        </div>

        <p className="text-xs font-semibold text-suave">
          El estado se maneja desde la agenda: sin conductor queda &quot;Sin asignar&quot;; con conductor o móvil, &quot;Asignado&quot;.
        </p>
        {estado.error ? (
          <p className="rounded-xl bg-error-suave px-3 py-2 text-sm font-semibold text-error">{estado.error}</p>
        ) : null}
        <Botones nuevo={!viaje} />
      </form>

      {altaPax ? (
        <Ventana titulo="Nuevo pasajero" icono={<UserPlus size={20} />} cerrar={() => setAltaPax(null)}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              guardarAltaPax(e.currentTarget);
            }}
            className="space-y-3"
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="label">Nombre</span>
                <input name="a_nombre" className="field" defaultValue={altaPax.nombre} required autoFocus />
              </label>
              <label className="block">
                <span className="label">Apellido</span>
                <input name="a_apellido" className="field" required />
              </label>
              <label className="block">
                <span className="label">Teléfono</span>
                <input name="a_tel" className="field" inputMode="tel" />
              </label>
              <label className="block">
                <span className="label">Dirección (domicilio)</span>
                <input name="a_dir" className="field" />
              </label>
            </div>
            <label className="block">
              <span className="label">Ubicación (link de Google Maps)</span>
              <input name="a_ubi" className="field" placeholder="https://maps.app.goo.gl/…" />
            </label>
            <p className="text-xs font-semibold text-suave">Solo nombre y apellido, sin títulos (CMT, Sr., Dr.).</p>
            {errorAlta ? <p className="text-sm font-bold text-error">{errorAlta}</p> : null}
            <button className="btn-primary">Agregar pasajero</button>
          </form>
        </Ventana>
      ) : null}

      {altaLugar ? (
        <Ventana titulo="Nuevo lugar" icono={<MapPin size={20} />} cerrar={() => setAltaLugar(null)}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              guardarAltaLugar(e.currentTarget);
            }}
            className="space-y-3"
          >
            <label className="block">
              <span className="label">Nombre del lugar</span>
              <input name="l_nombre" className="field" defaultValue={altaLugar.nombre} required autoFocus placeholder="Ej. AEROPUERTO" />
            </label>
            <label className="block">
              <span className="label">Dirección</span>
              <input name="l_dir" className="field" />
            </label>
            <label className="block">
              <span className="label">Ubicación (link de Google Maps)</span>
              <input name="l_ubi" className="field" placeholder="https://maps.app.goo.gl/…" />
            </label>
            <p className="text-xs font-semibold text-suave">Revisá que no exista ya con otro nombre. Queda para todos.</p>
            {errorAlta ? <p className="text-sm font-bold text-error">{errorAlta}</p> : null}
            <button className="btn-primary">Agregar lugar</button>
          </form>
        </Ventana>
      ) : null}
    </>
  );
}

function Ventana({ titulo, icono, cerrar, children }: { titulo: string; icono: React.ReactNode; cerrar: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center sm:p-4" onClick={cerrar}>
      <div onClick={(e) => e.stopPropagation()} className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-[28px] bg-white p-5 sm:rounded-[28px]">
        <div className="mb-3 flex items-center justify-between">
          <p className="flex items-center gap-2 font-display text-xl font-extrabold">
            <span className="text-brand">{icono}</span> {titulo}
          </p>
          <button type="button" onClick={cerrar} aria-label="Cerrar" className="text-suave">
            <X size={22} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
