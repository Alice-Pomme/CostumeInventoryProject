import { redirect } from "next/navigation";
import { requireManagerPage } from "@/lib/auth/manager";

type Props = { params: Promise<{ id: string }> };

export const dynamic = "force-dynamic";

export default async function AdminCommandeFichePage({ params }: Props) {
  const { id } = await params;
  await requireManagerPage(`/commandes/${id}`);
  redirect(`/commandes/${id}`);
}