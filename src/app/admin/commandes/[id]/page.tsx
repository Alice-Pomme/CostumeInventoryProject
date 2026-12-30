import { AppNav } from "@/components/AppNav";
import { AdminCommandeFicheClient } from "@/components/AdminCommandeFicheClient";
import { requireManagerPage } from "@/lib/auth/manager";

type Props = { params: Promise<{ id: string }> };

export const dynamic = "force-dynamic";

export default async function AdminCommandeFichePage({ params }: Props) {
  const { id } = await params;
  await requireManagerPage(`/admin/commandes/${id}`);
  return (
    <>
      <AppNav />
      <AdminCommandeFicheClient id={id} />
    </>
  );
}
