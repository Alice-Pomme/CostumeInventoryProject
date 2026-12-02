import { AppNav } from "@/components/AppNav";
import { AdminCommandeFicheClient } from "@/components/AdminCommandeFicheClient";

type Props = { params: Promise<{ id: string }> };

export const dynamic = "force-dynamic";

export default async function AdminCommandeFichePage({ params }: Props) {
  const { id } = await params;
  return (
    <>
      <AppNav />
      <AdminCommandeFicheClient id={id} />
    </>
  );
}
