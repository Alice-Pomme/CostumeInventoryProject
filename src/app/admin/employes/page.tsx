import { AppNav } from "@/components/AppNav";
import { EmployesClient } from "@/components/EmployesClient";
import { requireAdminPage } from "@/lib/auth/manager";

export const dynamic = "force-dynamic";

export default async function EmployesPage() {
  await requireAdminPage();
  return (
    <>
      <AppNav />
      <EmployesClient />
    </>
  );
}
