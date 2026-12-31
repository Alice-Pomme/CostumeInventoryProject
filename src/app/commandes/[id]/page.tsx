import { AppNav } from "@/components/AppNav";
import { AdminCommandeFicheClient } from "@/components/AdminCommandeFicheClient";
import { requireManagerPage } from "@/lib/auth/manager";

type Props = { params: Promise<{ id: string }> };

export const dynamic = "force-dynamic";

export default async function CommandeDetailPage({ params }: Props) {
  const { id } = await params;
  const manager = await requireManagerPage(`/commandes/${id}`);
  return (
    <>
      <AppNav />
      <AdminCommandeFicheClient id={id} managerRole={manager.role} />
    </>
  );
}