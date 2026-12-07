import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { esAdminRol, perfilActual } from "@/lib/permisos";

/** Sibarys Agenda: por ahora, solo para la administración. */
export default async function AgendaLayout({ children }: { children: React.ReactNode }) {
  const yo = await perfilActual(createClient());
  if (!yo) redirect("/login");
  if (!esAdminRol(yo.rol)) redirect("/dashboard");
  return <>{children}</>;
}
