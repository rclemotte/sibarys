import type { Estado } from "./actions";

/** Mensaje de error o éxito de un formulario. */
export default function Mensaje({ estado }: { estado: Estado }) {
  if (estado.error)
    return <p className="rounded-xl bg-error-suave px-3 py-2 text-sm font-semibold text-error">{estado.error}</p>;
  if (estado.success)
    return <p className="rounded-xl bg-ok-suave px-3 py-2 text-sm font-semibold text-ok">{estado.success}</p>;
  return null;
}
