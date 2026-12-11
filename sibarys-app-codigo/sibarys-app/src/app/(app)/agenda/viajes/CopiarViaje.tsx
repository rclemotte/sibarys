"use client";

import { useState } from "react";
import { Check, MessageCircle } from "lucide-react";
import { mensajeViaje, type Viaje } from "@/lib/viajes";

/** Copia el mensaje de WhatsApp de este traslado, para pasarlo de a uno. */
export default function CopiarViaje({ viaje }: { viaje: Viaje }) {
  const [ok, setOk] = useState(false);
  async function copiar() {
    await navigator.clipboard.writeText(mensajeViaje(viaje));
    setOk(true);
    setTimeout(() => setOk(false), 2500);
  }
  return (
    <button
      type="button"
      onClick={copiar}
      title="Copiar el mensaje de este traslado para el WhatsApp del conductor"
      className={`btn-chico whitespace-nowrap ${ok ? "bg-ok-suave text-ok" : "bg-brand-suave text-brand-dark"}`}
    >
      {ok ? <Check size={15} /> : <MessageCircle size={15} />} {ok ? "Copiado" : "WhatsApp"}
    </button>
  );
}
