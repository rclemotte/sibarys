/** Número de voucher para mostrar: V-000123 (o el inicio del id si falta el SQL). */
export function numeroVoucher(v: { id: string; voucher_nro?: number | null }): string {
  return v.voucher_nro ? `V-${String(v.voucher_nro).padStart(6, "0")}` : `V-${v.id.slice(0, 8).toUpperCase()}`;
}
