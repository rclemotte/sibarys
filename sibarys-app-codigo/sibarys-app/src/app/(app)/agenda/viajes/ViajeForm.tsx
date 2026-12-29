"use client";

import { useMemo, useState } from "react";
import { useFormState, useFormStatus } from "react-dom";
import { Building2, Car, MapPin, UserPlus, UserRound, X } from "lucide-react";
import { DOMICILIO, type Viaje } from "@/lib/viajes";
import { crearClienteRapido, crearLugar, crearPasajeroRapido, guardarViaje, type Estado } from "./actions";
import { crearConductorRapido } from "../../admin/choferes/actions";
import { crearVehiculoRapido } from "../../admin/vehiculos/actions";
import Combo, { type Opcion } from "../Combo";
import type { DatosForm } from "./sugerencias";
import UbicacionInput from "@/components/UbicacionInput";
import { NOMBRE_SERVICIO, servicioDe } from "@/lib/viajes";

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
  const [extrasCli, setExtrasCli] = useState<DatosForm["clientes"]>([]);
  const [extrasCho, setExtrasCho] = useState<DatosForm["choferes"]>([]);
  const [extrasVeh, setExtrasVeh] = useState<DatosForm["vehiculos"]>([]);
  const unir = <T extends { id: string }>(a: T[], b: T[]) => [...a, ...b.filter((x) => !a.some((y) => y.id === x.id))];
  const clientes = unir(datos.clientes, extrasCli);
  const choferes = unir(datos.choferes, extrasCho);
  const vehiculos = unir(datos.vehiculos, extrasVeh);
  const [altaCli, setAltaCli] = useState<{ nombre: string } | null>(null);
  const [altaCho, setAltaCho] = useState<{ nombre: string } | null>(null);
  const [altaVeh, setAltaVeh] = useState<{ nombre: string } | null>(null);
  const [guardandoAlta, setGuardandoAlta] = useState(false);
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
  const tipoCliente = clientes.find((c) => c.id === cliente)?.tipo;

  /** Corre un alta rápida sin tocar nada del traslado que se está cargando. */
  async function alta<T extends { error?: string }>(fn: () => Promise<T>, listo: (r: T) => void) {
    if (guardandoAlta) return;
    setGuardandoAlta(true);
    try {
      const r = await fn();
      if (r.error) setErrorAlta(r.error);
      else {
        listo(r);
        setErrorAlta(null);
      }
    } catch {
      setErrorAlta("No se pudo guardar. Probá de nuevo.");
    }
    setGuardandoAlta(false);
  }
  const val = (f: HTMLFormElement, n: string) => (f.elements.namedItem(n) as HTMLInputElement | HTMLSelectElement).value;

  function guardarAltaCli(f: HTMLFormElement) {
    alta(
      () => crearClienteRapido(val(f, "c_nombre"), val(f, "c_tipo")),
      (r) => {
        setExtrasCli((x) => [...x, { id: r.id!, nombre: r.nombre!, tipo: r.tipo ?? "variable" }]);
        setCliente(r.id!);
        setPax([]);
        setAltaCli(null);
      }
    );
  }
  function guardarAltaCho(f: HTMLFormElement) {
    alta(
      () => crearConductorRapido(val(f, "k_nombre"), val(f, "k_cedula"), val(f, "k_tel"), val(f, "k_pass")),
      (r) => {
        setExtrasCho((x) => [...x, { id: r.id!, nombre: r.nombre!, detalle: r.detalle ?? null }]);
        setChofer(r.id!);
        setAltaCho(null);
      }
    );
  }
  function guardarAltaVeh(f: HTMLFormElement) {
    alta(
      () => crearVehiculoRapido(val(f, "v_nombre"), val(f, "v_patente"), val(f, "v_marca"), val(f, "v_modelo"), val(f, "v_comb")),
      (r) => {
        setExtrasVeh((x) => [...x, { id: r.id!, nombre: r.nombre!, detalle: r.detalle ?? null }]);
        setMovil(r.id!);
        setAltaVeh(null);
      }
    );
  }

  function guardarAltaPax(f: HTMLFormElement) {
    alta(
      () => crearPasajeroRapido(cliente, val(f, "a_nombre"), val(f, "a_apellido"), val(f, "a_tel"), val(f, "a_dir"), val(f, "a_ubi")),
      (r) => {
        setExtrasPax((x) => [...x, { id: r.id!, nombre: r.nombre!, detalle: r.detalle ?? null, cliente_id: cliente }]);
        setPax((p) => (p.includes(r.id!) ? p : [...p, r.id!]));
        setAltaPax(null);
      }
    );
  }
  function guardarAltaLugar(f: HTMLFormElement) {
    const para = altaLugar?.para;
    alta(
      () => crearLugar(val(f, "l_nombre"), val(f, "l_dir"), val(f, "l_ubi")),
      (r) => {
        setLugares((ls) => (ls.some((l) => l.id === r.id) ? ls : [...ls, { id: r.id!, nombre: r.nombre!, detalle: r.detalle ?? null }]));
        (para === "desde" ? setDesde : setHasta)(`lugar:${r.id}`);
        setAltaLugar(null);
      }
    );
  }
  const cerrarAlta = () => {
    setAltaPax(null);
    setAltaLugar(null);
    setAltaCli(null);
    setAltaCho(null);
    setAltaVeh(null);
    setErrorAlta(null);
  };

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
            <input type="date" name="fecha" className="field" defaultValue={viaje?.fecha ?? fecha} min="2020-01-01" max="2035-12-31" required />
          </label>
          <label className="block">
            <span className="label">Hora</span>
            <input type="time" name="hora" className="field" defaultValue={viaje?.hora?.slice(0, 5) ?? ""} required />
          </label>
          <div>
            <span className="label">Cliente</span>
            <Combo
              nombre="cliente_id"
              opciones={clientes.map((c) => ({ valor: c.id, texto: c.nombre }))}
              valor={cliente}
              alCambiar={(v) => {
                setCliente(v);
                setPax([]);
              }}
              placeholder="Elegí el cliente…"
              requerido
              antes={viaje && !viaje.cliente_id ? viaje.empresa : null}
              alAgregar={datos.puede.clientes ? (b) => setAltaCli({ nombre: b }) : undefined}
              textoAgregar="Dar de alta cliente"
              vacio={datos.puede.clientes ? "No está." : "No está. Pedile al súper admin que lo cargue."}
            />
            {!datos.puede.clientes ? (
              <p className="mt-1 text-xs font-semibold text-suave">¿Falta el cliente? Pedile al súper admin que lo cargue.</p>
            ) : null}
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
              placeholder={`Agregar pasajero de ${clientes.find((c) => c.id === cliente)?.nombre ?? "el cliente"}…`}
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
              opciones={choferes.map((c) => ({ valor: c.id, texto: c.nombre, detalle: c.detalle }))}
              valor={chofer}
              alCambiar={setChofer}
              placeholder="Sin asignar"
              antes={viaje && !viaje.chofer_id ? viaje.conductor : null}
              alAgregar={datos.puede.conductores ? (b) => setAltaCho({ nombre: b }) : undefined}
              textoAgregar="Dar de alta conductor"
            />
          </div>
          <div>
            <span className="label">Móvil</span>
            <Combo
              nombre="vehiculo_id"
              opciones={vehiculos.map((v) => ({ valor: v.id, texto: v.nombre, detalle: v.detalle }))}
              valor={movil}
              alCambiar={setMovil}
              placeholder="Sin asignar"
              antes={viaje && !viaje.vehiculo_id ? viaje.movil : null}
              alAgregar={datos.puede.vehiculos ? (b) => setAltaVeh({ nombre: b }) : undefined}
              textoAgregar="Dar de alta móvil"
            />
          </div>
        </div>

        <fieldset>
          <legend className="label">Servicio</legend>
          <div className="flex flex-wrap gap-2">
            {(["variable", "fijo"] as const).map((s) => (
              <label
                key={s}
                className="cursor-pointer rounded-full border border-linea bg-white px-4 py-2 text-sm font-extrabold text-suave has-[:checked]:border-brand has-[:checked]:bg-brand-suave has-[:checked]:text-tinta"
              >
                <input
                  type="radio"
                  name="servicio"
                  value={s}
                  defaultChecked={(viaje ? servicioDe(viaje) : "variable") === s}
                  className="sr-only"
                />
                {NOMBRE_SERVICIO[s]}
              </label>
            ))}
          </div>
        </fieldset>

        <div className="grid gap-3 sm:grid-cols-4">
          <label className="block">
            <span className="label">Número de vuelo</span>
            <input
              name="vuelo"
              className="field uppercase"
              defaultValue={viaje?.vuelo ?? ""}
              placeholder="Ej. LA1302"
              autoComplete="off"
            />
          </label>
          <label className="block">
            <span className="label">Espera</span>
            <input name="espera" className="field" defaultValue={viaje?.espera ?? ""} placeholder="Ej. 1 hora" />
          </label>
          <label className="block sm:col-span-2">
            <span className="label">Otros datos</span>
            <input name="notas" className="field" defaultValue={viaje?.notas ?? ""} placeholder="Contacto, indicaciones…" />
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
        <Ventana titulo="Nuevo pasajero" icono={<UserPlus size={20} />} cerrar={cerrarAlta}>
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
            <div className="block">
              <span className="label">Ubicación</span>
              <UbicacionInput name="a_ubi" campoDireccion="a_dir" />
            </div>
            <p className="text-xs font-semibold text-suave">Solo nombre y apellido, sin títulos (CMT, Sr., Dr.).</p>
            {errorAlta ? <p className="text-sm font-bold text-error">{errorAlta}</p> : null}
            <button className="btn-primary" disabled={guardandoAlta}>{guardandoAlta ? "Guardando…" : "Agregar pasajero"}</button>
          </form>
        </Ventana>
      ) : null}

      {altaLugar ? (
        <Ventana titulo="Nuevo lugar" icono={<MapPin size={20} />} cerrar={cerrarAlta}>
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
            <div className="block">
              <span className="label">Ubicación</span>
              <UbicacionInput name="l_ubi" campoDireccion="l_dir" />
            </div>
            <p className="text-xs font-semibold text-suave">Revisá que no exista ya con otro nombre. Queda para todos.</p>
            {errorAlta ? <p className="text-sm font-bold text-error">{errorAlta}</p> : null}
            <button className="btn-primary" disabled={guardandoAlta}>{guardandoAlta ? "Guardando…" : "Agregar lugar"}</button>
          </form>
        </Ventana>
      ) : null}
      {altaCli ? (
        <Ventana titulo="Nuevo cliente" icono={<Building2 size={20} />} cerrar={cerrarAlta}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              guardarAltaCli(e.currentTarget);
            }}
            className="space-y-3"
          >
            <label className="block">
              <span className="label">Nombre del cliente</span>
              <input name="c_nombre" className="field" defaultValue={altaCli.nombre} required autoFocus />
            </label>
            <label className="block">
              <span className="label">Tipo de cliente</span>
              <select name="c_tipo" className="field" defaultValue={datos.tipos.find((t) => t.base === "variable")?.valor ?? datos.tipos[0]?.valor}>
                {datos.tipos.map((t) => (
                  <option key={t.valor} value={t.valor}>
                    {t.nombre}
                  </option>
                ))}
              </select>
            </label>
            <p className="text-xs font-semibold text-suave">RUC, contacto y demás datos se completan después en la ficha del cliente.</p>
            {errorAlta ? <p className="text-sm font-bold text-error">{errorAlta}</p> : null}
            <button className="btn-primary" disabled={guardandoAlta}>{guardandoAlta ? "Guardando…" : "Agregar cliente"}</button>
          </form>
        </Ventana>
      ) : null}

      {altaCho ? (
        <Ventana titulo="Nuevo conductor" icono={<UserRound size={20} />} cerrar={cerrarAlta}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              guardarAltaCho(e.currentTarget);
            }}
            className="space-y-3"
          >
            <label className="block">
              <span className="label">Nombre y apellido</span>
              <input name="k_nombre" className="field" defaultValue={altaCho.nombre} required autoFocus />
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="label">Cédula (es su usuario)</span>
                <input name="k_cedula" className="field" inputMode="numeric" required />
              </label>
              <label className="block">
                <span className="label">WhatsApp</span>
                <input name="k_tel" className="field" inputMode="tel" placeholder="0981 123 456" />
              </label>
            </div>
            <label className="block">
              <span className="label">Contraseña inicial</span>
              <input name="k_pass" className="field" minLength={6} required autoComplete="new-password" />
            </label>
            <p className="text-xs font-semibold text-suave">Con la cédula y esta contraseña entra a la app del conductor.</p>
            {errorAlta ? <p className="text-sm font-bold text-error">{errorAlta}</p> : null}
            <button className="btn-primary" disabled={guardandoAlta}>{guardandoAlta ? "Guardando…" : "Agregar conductor"}</button>
          </form>
        </Ventana>
      ) : null}

      {altaVeh ? (
        <Ventana titulo="Nuevo móvil" icono={<Car size={20} />} cerrar={cerrarAlta}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              guardarAltaVeh(e.currentTarget);
            }}
            className="space-y-3"
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="label">Móvil (nombre)</span>
                <input name="v_nombre" className="field" defaultValue={altaVeh.nombre} required autoFocus placeholder="Ej. STARIA 283" />
              </label>
              <label className="block">
                <span className="label">Chapa</span>
                <input name="v_patente" className="field" required />
              </label>
              <label className="block">
                <span className="label">Marca</span>
                <input name="v_marca" className="field" />
              </label>
              <label className="block">
                <span className="label">Modelo</span>
                <input name="v_modelo" className="field" />
              </label>
            </div>
            <label className="block">
              <span className="label">Combustible</span>
              <select name="v_comb" className="field" required defaultValue="">
                <option value="" disabled>
                  Elegí…
                </option>
                {datos.combustibles.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nombre}
                  </option>
                ))}
              </select>
            </label>
            <p className="text-xs font-semibold text-suave">Los demás datos (año, tanque, consumo) se completan después en Vehículos.</p>
            {errorAlta ? <p className="text-sm font-bold text-error">{errorAlta}</p> : null}
            <button className="btn-primary" disabled={guardandoAlta}>{guardandoAlta ? "Guardando…" : "Agregar móvil"}</button>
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
