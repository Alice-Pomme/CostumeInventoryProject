import { AppNav } from "@/components/AppNav";
import { CostumeEditClient } from "@/components/CostumeEditClient";
import { requireManagerPage } from "@/lib/auth/manager";

type Props = { params: Promise<{ id: string }> };

/** Edit costume fields, pieces, and ordre d’habillage. */
export default async function CostumeEditPage({ params }: Props) {
  const { id } = await params;
  await requireManagerPage(`/costumes/${id}/edit`);
  return (
    <>
      <AppNav />
      <CostumeEditClient costumeId={id} />
    </>
  );
}
