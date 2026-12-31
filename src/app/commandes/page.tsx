import { AppNav } from "@/components/AppNav";
import { AdminCommandesClient } from "@/components/AdminCommandesClient";
import { requireManagerPage } from "@/lib/auth/manager";

export const dynamic = "force-dynamic";

export default async function CommandesPage() {
  const manager = await requireManagerPage("/commandes");
  return (
    <>
      <AppNav />
      <AdminCommandesClient managerRole={manager.role} />
    </>
  );
}