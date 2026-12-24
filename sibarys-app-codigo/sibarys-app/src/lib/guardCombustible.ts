import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { esAdminRol, perfilActual, tienePermiso } from "@/lib/permisos";

/** ¿Puede usar el módulo de Combustible? (los conductores siempre; los coordinadores, con permiso) */
export function veCombustible(perfil: { rol?: string | null } | null): boolean {
  if (!perfil) return false;
  if (!esAdminRol(perfil.rol)) return true;
  return tienePermiso(perfil as Parameters<typeof tienePermiso>[0], "puede_ver_combustible");
}

/** Corta el acceso a las pantallas de Combustible a quien no tiene el permiso. */
export async function exigirCombustible() {
  const yo = await perfilActual(createClient());
  if (yo && !veCombustible(yo)) redirect("/agenda/viajes");
}
