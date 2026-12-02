import { AppNav } from "@/components/AppNav";
import { AdminCommandesClient } from "@/components/AdminCommandesClient";

export const dynamic = "force-dynamic";

export default function AdminPage() {
  return (
    <>
      <AppNav />
      <AdminCommandesClient />
    </>
  );
}
