import { AppNav } from "@/components/AppNav";
import { CostumesClient } from "@/components/CostumesClient";
import { requireManagerPage } from "@/lib/auth/manager";

/** Shell — list/create via manager /api/costumes. */
export default async function CostumesPage() {
  await requireManagerPage("/costumes");
  return (
    <>
      <AppNav />
      <CostumesClient />
    </>
  );
}
