"use client";

import { useState } from "react";
import { Check, Send } from "lucide-react";
import { fechaLarga, fechaMensaje, horaCorta, saludo, telefonoWhatsapp, type Viaje } from "@/lib/viajes";
import { numeroVoucher } from "@/lib/voucher";

export type DatosEnvio = {
  telefono: string | null;
  /** El chofer es un usuario del sistema (nombre cargado con el apellido primero). */
  esUsuario: boolean;
  pasajeros: { nombre: string; direccion: string | null; ubicacion: string | null; telefono?: string | null }[];
  desdeUbicacion: string | null;
  hastaUbicacion: string | null;
};

/**
 * Texto del traslado con los links de Maps. Sin emojis: al abrir WhatsApp
 * desde un link, en la compu llegan como signos de pregunta.
 */
function texto(v: Viaje, d: DatosEnvio): string {
  const domicilio = v.desde === "DOMICILIO" || v.hasta === "DOMICILIO";
  const conDireccion = (p: DatosEnvio["pasajeros"][number]) => {
    const extra = domicilio ? [p.direccion, p.ubicacion].filter(Boolean).join(" ") : "";
    const tel = p.telefono ? ` · Tel. ${p.telefono}` : "";
    return `${p.nombre}${tel}${extra ? ` (${extra})` : ""}`;
  };
  const bloques: string[][] = [];
  bloques.push([`${saludo(v.conductor, d.esUsuario)}, te paso un traslado:`]);
  bloques.push([
    `*${fechaMensaje(v.fecha)}*`,
    `Hora: *${horaCorta(v.hora)}*`,
    `Voucher: ${numeroVoucher(v as Viaje & { voucher_nro?: number | null })}`,
  ]);

  const cli = [`Cliente: *${v.empresa ?? ""}*`];
  if (d.pasajeros.length === 1) cli.push(`Pasajero: ${conDireccion(d.pasajeros[0])}`);
  else if (d.pasajeros.length > 1) {
    cli.push("Pasajeros:");
    for (const p of d.pasajeros) cli.push(`- ${conDireccion(p)}`);
  } else if (v.pasajeros) cli.push(`${/[,/;\n]| y /i.test(v.pasajeros) ? "Pasajeros" : "Pasajero"}: ${v.pasajeros}`);
  bloques.push(cli);

  bloques.push([`Desde: *${v.desde ?? "-"}*`, ...(d.desdeUbicacion ? [d.desdeUbicacion] : [])]);
  bloques.push([`Hasta: *${v.hasta ?? "-"}*`, ...(d.hastaUbicacion ? [d.hastaUbicacion] : [])]);

  const resto: string[] = [];
  if (v.movil) resto.push(`Móvil: ${v.movil}`);
  if (v.vuelo) resto.unshift(`Vuelo: *${v.vuelo}*`);
  if (v.espera) resto.push(`Espera: ${v.espera}`);
  if (v.notas) resto.push(`Otros datos: ${v.notas}`);
  if (resto.length) bloques.push(resto);

  bloques.push(["Por favor confirmá que lo recibiste."]);
  return bloques.map((b) => b.join("\n")).join("\n\n");
}

/** Dibuja la tarjeta del traslado (como se ve en la agenda). */
async function imagen(v: Viaje, d: DatosEnvio): Promise<Blob> {
  const W = 1080;
  const fam = getComputedStyle(document.body).fontFamily || "sans-serif";
  const c = document.createElement("canvas");
  const ctx = c.getContext("2d")!;
  const filas: [string, string][] = [
    ["CLIENTE", v.empresa ?? "—"],
    ["PASAJEROS", d.pasajeros.length ? d.pasajeros.map((p) => p.nombre).join(" · ") : v.pasajeros ?? "—"],
    ["DESDE", v.desde ?? "—"],
    ["HASTA", v.hasta ?? "—"],
    ...(v.vuelo ? ([["VUELO", v.vuelo]] as [string, string][]) : []),
    ["CONDUCTOR", v.conductor ?? "Sin asignar"],
    ["MÓVIL", v.movil ?? "—"],
  ];
  if (v.espera) filas.push(["ESPERA", v.espera]);
  if (v.notas) filas.push(["OTROS DATOS", v.notas]);

  // Medir para calcular el alto
  const ajustar = (t: string, fuente: string, ancho: number) => {
    ctx.font = fuente;
    const out: string[] = [];
    let linea = "";
    for (const w of t.split(" ")) {
      const prueba = linea ? `${linea} ${w}` : w;
      if (ctx.measureText(prueba).width > ancho && linea) {
        out.push(linea);
        linea = w;
      } else linea = prueba;
    }
    out.push(linea);
    return out;
  };
  const fValor = `700 40px ${fam}`;
  const bloques = filas.map(([k, val]) => ({ k, lineas: ajustar(val, fValor, W - 160) }));
  const alto = 330 + bloques.reduce((a, b) => a + 44 + b.lineas.length * 50 + 22, 0) + 60;
  c.width = W;
  c.height = alto;

  ctx.fillStyle = "#FBF7F1";
  ctx.fillRect(0, 0, W, alto);
  ctx.fillStyle = "#1C1819";
  ctx.fillRect(0, 0, W, 250);
  ctx.fillStyle = "#E0AE4C";
  ctx.font = `800 30px ${fam}`;
  ctx.fillText("SIBARYS · TRASLADO", 80, 80);
  ctx.fillStyle = "#FFFFFF";
  ctx.font = `800 110px ${fam}`;
  ctx.fillText(horaCorta(v.hora), 80, 200);
  ctx.font = `600 34px ${fam}`;
  ctx.fillStyle = "#E9E2DA";
  const f = fechaLarga(v.fecha);
  ctx.fillText(f, W - 80 - ctx.measureText(f).width, 200);

  let y = 320;
  for (const b of bloques) {
    ctx.fillStyle = "#9A8F86";
    ctx.font = `800 24px ${fam}`;
    ctx.fillText(b.k, 80, y);
    y += 50;
    ctx.fillStyle = "#1C1819";
    ctx.font = fValor;
    for (const l of b.lineas) {
      ctx.fillText(l, 80, y);
      y += 50;
    }
    y += 22;
  }
  ctx.fillStyle = "#E0AE4C";
  ctx.fillRect(0, alto - 14, W, 14);
  return new Promise((res) => c.toBlob((b) => res(b!), "image/png"));
}

/**
 * Manda el traslado al conductor: copia la imagen del traslado y abre su chat
 * de WhatsApp con el texto (con links de Maps). En el celular se comparte la imagen.
 */
export default function EnviarChofer({ viaje, datos }: { viaje: Viaje; datos: DatosEnvio }) {
  const [msg, setMsg] = useState<string | null>(null);
  const tel = telefonoWhatsapp(datos.telefono);

  async function enviar() {
    const t = texto(viaje, datos);
    const blobPromesa = imagen(viaje, datos);
    const movil = /Android|iPhone|iPad/i.test(navigator.userAgent);
    try {
      if (movil && navigator.canShare) {
        const archivo = new File([await blobPromesa], `traslado-${horaCorta(viaje.hora).replace(":", "")}.png`, { type: "image/png" });
        if (navigator.canShare({ files: [archivo] })) {
          await navigator.share({ files: [archivo], text: t });
          setMsg("Compartido");
          return;
        }
      }
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blobPromesa })]);
      if (tel) {
        window.open(`https://wa.me/${tel}?text=${encodeURIComponent(t)}`, "_blank", "noopener");
        setMsg("Imagen copiada: pegala en el chat (Ctrl+V)");
      } else {
        setMsg("El conductor no tiene teléfono cargado. Imagen copiada.");
      }
    } catch {
      // Si el navegador no deja copiar imágenes, al menos el texto
      await navigator.clipboard.writeText(t).catch(() => {});
      if (tel) window.open(`https://wa.me/${tel}?text=${encodeURIComponent(t)}`, "_blank", "noopener");
      setMsg(tel ? "Se abrió el chat con el texto" : "Texto copiado (sin teléfono del conductor)");
    }
    setTimeout(() => setMsg(null), 5000);
  }

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <button
        type="button"
        onClick={enviar}
        title={tel ? "Copiar la imagen del traslado y abrir el WhatsApp del conductor" : "El conductor no tiene teléfono cargado"}
        className={`btn-chico whitespace-nowrap ${msg ? "bg-ok-suave text-ok" : "bg-[#25D366] text-white"}`}
      >
        {msg ? <Check size={15} /> : <Send size={15} />} {msg ? "Listo" : "Enviar al conductor"}
      </button>
      {msg ? <span className="max-w-[180px] text-[11px] font-bold leading-tight text-ok">{msg}</span> : null}
    </span>
  );
}
