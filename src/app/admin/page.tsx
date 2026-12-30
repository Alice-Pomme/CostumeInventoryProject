import { AppNav } from "@/components/AppNav";
import { AdminCommandesClient } from "@/components/AdminCommandesClient";
import { requireManagerPage } from "@/lib/auth/manager";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  await requireManagerPage("/admin");
  return (
    <>
      <AppNav />
      <AdminCommandesClient />
    </>
  );
}
