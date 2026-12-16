"use client";

import { useEffect, useRef, useState } from "react";
import { MapPin, Search, X } from "lucide-react";
import "leaflet/dist/leaflet.css";

const CENTRO: [number, number] = [-25.27, -57.56]; // Asunción / Luque

/** Coordenadas de un link de Maps, si las trae. */
function coordenadas(v: string): [number, number] | null {
  const m = v.match(/(-?\d{1,2}\.\d{3,})\s*,\s*(-?\d{1,3}\.\d{3,})/) || v.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
  return m ? [parseFloat(m[1]), parseFloat(m[2])] : null;
}

export const linkDePunto = (lat: number, lng: number) =>
  `https://www.google.com/maps?q=${lat.toFixed(6)},${lng.toFixed(6)}`;

type Resultado = { display_name: string; lat: string; lon: string };

/**
 * Campo "ubicacion": se puede pegar un link de Maps o marcar el punto en un
 * mapa (buscando la dirección y moviendo el pin). Se guarda como link de
 * Google Maps con coordenadas, que es lo que le llega al chofer.
 */
export default function UbicacionInput({
  defaultValue,
  direccion,
  name = "ubicacion",
  campoDireccion = "direccion",
}: {
  defaultValue?: string | null;
  /** Para buscar de entrada al abrir el mapa. */
  direccion?: string | null;
  name?: string;
  /** Nombre del campo de dirección del mismo formulario, para buscarla. */
  campoDireccion?: string;
}) {
  const [valor, setValor] = useState(defaultValue ?? "");
  const [abierto, setAbierto] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  // Si el formulario se resetea (después de agregar), vaciar también.
  useEffect(() => {
    const f = input.current?.form;
    if (!f) return;
    const r = () => setValor(defaultValue ?? "");
    f.addEventListener("reset", r);
    return () => f.removeEventListener("reset", r);
  }, [defaultValue]);

  const punto = coordenadas(valor);

  return (
    <div className="space-y-1.5">
      <div className="flex gap-2">
        <input
          ref={input}
          name={name}
          value={valor}
          onChange={(e) => setValor(e.target.value)}
          className="field min-w-0 flex-1"
          placeholder="Marcá en el mapa o pegá un link"
          autoComplete="off"
        />
        <button type="button" onClick={() => setAbierto(true)} className="btn-chico shrink-0 bg-brand-suave text-brand-dark">
          <MapPin size={16} /> Mapa
        </button>
      </div>
      {valor ? (
        <a href={valor} target="_blank" rel="noreferrer" className="text-xs font-bold text-brand-dark underline">
          {punto ? "Ver punto marcado" : "Ver link"}
        </a>
      ) : null}
      {abierto ? (
        <MapaModal
          inicial={punto}
          buscarInicial={(input.current?.form?.elements.namedItem(campoDireccion) as HTMLInputElement | null)?.value || direccion || ""}
          cerrar={() => setAbierto(false)}
          elegir={(lat, lng) => {
            setValor(linkDePunto(lat, lng));
            setAbierto(false);
          }}
        />
      ) : null}
    </div>
  );
}

function MapaModal({
  inicial,
  buscarInicial,
  cerrar,
  elegir,
}: {
  inicial: [number, number] | null;
  buscarInicial: string;
  cerrar: () => void;
  elegir: (lat: number, lng: number) => void;
}) {
  const caja = useRef<HTMLDivElement>(null);
  const mapa = useRef<import("leaflet").Map | null>(null);
  const pin = useRef<import("leaflet").Marker | null>(null);
  const [pos, setPos] = useState<[number, number] | null>(inicial);
  const [q, setQ] = useState(buscarInicial);
  const [resultados, setResultados] = useState<Resultado[]>([]);
  const [buscando, setBuscando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  useEffect(() => {
    let vivo = true;
    (async () => {
      const L = (await import("leaflet")).default;
      if (!vivo || !caja.current || mapa.current) return;
      const m = L.map(caja.current, { zoomControl: true }).setView(inicial ?? CENTRO, inicial ? 17 : 12);
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: "© OpenStreetMap",
      }).addTo(m);
      const icono = L.divIcon({
        className: "",
        html: '<div style="width:30px;height:30px;border-radius:50% 50% 50% 0;background:#C62828;transform:rotate(-45deg);border:3px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.4)"></div>',
        iconSize: [30, 30],
        iconAnchor: [15, 30],
      });
      const poner = (lat: number, lng: number) => {
        if (!pin.current) {
          pin.current = L.marker([lat, lng], { draggable: true, icon: icono }).addTo(m);
          pin.current.on("dragend", () => {
            const p = pin.current!.getLatLng();
            setPos([p.lat, p.lng]);
          });
        } else pin.current.setLatLng([lat, lng]);
        setPos([lat, lng]);
      };
      if (inicial) poner(inicial[0], inicial[1]);
      m.on("click", (e: import("leaflet").LeafletMouseEvent) => poner(e.latlng.lat, e.latlng.lng));
      mapa.current = m;
      (m as unknown as { _poner: typeof poner })._poner = poner;
      setTimeout(() => m.invalidateSize(), 100);
      if (!inicial && buscarInicial.trim()) buscar(buscarInicial);
    })();
    return () => {
      vivo = false;
      mapa.current?.remove();
      mapa.current = null;
      pin.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function buscar(texto = q) {
    const t = texto.trim();
    if (!t) return;
    setBuscando(true);
    setAviso(null);
    try {
      const r = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=5&countrycodes=py&accept-language=es&q=${encodeURIComponent(t)}`
      );
      const data = (await r.json()) as Resultado[];
      setResultados(data);
      if (!data.length) setAviso("No encontré esa dirección. Acercá el mapa y tocá el lugar.");
      else if (data.length === 1) ir(data[0]);
    } catch {
      setAviso("No se pudo buscar. Acercá el mapa y tocá el lugar.");
    }
    setBuscando(false);
  }

  function ir(r: Resultado) {
    const lat = parseFloat(r.lat);
    const lng = parseFloat(r.lon);
    mapa.current?.setView([lat, lng], 17);
    (mapa.current as unknown as { _poner?: (a: number, b: number) => void })?._poner?.(lat, lng);
    setResultados([]);
  }

  return (
    <div
      className="fixed inset-0 z-[80] flex items-end justify-center bg-tinta/60 p-0 sm:items-center sm:p-4"
      onClick={(e) => {
        e.stopPropagation();
        cerrar();
      }}
    >
      <div className="flex h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-3xl bg-white sm:h-[80vh] sm:rounded-3xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between gap-2 border-b border-linea px-4 py-3">
          <p className="font-display text-lg font-extrabold">Marcar ubicación</p>
          <button type="button" onClick={cerrar} className="rounded-full p-1.5 hover:bg-fondo" aria-label="Cerrar">
            <X size={20} />
          </button>
        </div>
        <div className="relative space-y-1 px-4 py-3">
          <div className="flex gap-2">
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  buscar();
                }
              }}
              placeholder="Buscar dirección o lugar (ej. Aeropuerto Silvio Pettirossi)"
              className="field min-w-0 flex-1"
              autoComplete="off"
            />
            <button type="button" onClick={() => buscar()} className="btn-chico shrink-0 bg-neutro-suave text-tinta" disabled={buscando}>
              <Search size={16} /> {buscando ? "…" : "Buscar"}
            </button>
          </div>
          <p className="text-xs font-semibold text-suave">Tocá el mapa para poner el pin, o arrastralo hasta la puerta exacta.</p>
          {aviso ? <p className="text-xs font-bold text-alerta">{aviso}</p> : null}
          {resultados.length > 1 ? (
            <ul className="absolute left-4 right-4 top-[56px] z-[1000] max-h-60 overflow-auto rounded-2xl border border-linea bg-white shadow-suave">
              {resultados.map((r, i) => (
                <li key={i}>
                  <button type="button" onClick={() => ir(r)} className="block w-full px-3 py-2 text-left text-sm hover:bg-fondo">
                    {r.display_name}
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
        <div ref={caja} className="min-h-0 flex-1" />
        <div className="flex items-center justify-between gap-2 border-t border-linea px-4 py-3">
          <span className="text-xs font-semibold text-suave">{pos ? `${pos[0].toFixed(5)}, ${pos[1].toFixed(5)}` : "Sin punto marcado"}</span>
          <button type="button" className="btn-primary" disabled={!pos} onClick={() => pos && elegir(pos[0], pos[1])}>
            Usar este punto
          </button>
        </div>
      </div>
    </div>
  );
}
