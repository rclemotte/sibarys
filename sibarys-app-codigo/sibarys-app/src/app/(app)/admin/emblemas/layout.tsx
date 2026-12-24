import { exigirCombustible } from "@/lib/guardCombustible";

export default async function CombustibleLayout({ children }: { children: React.ReactNode }) {
  await exigirCombustible();
  return children;
}
