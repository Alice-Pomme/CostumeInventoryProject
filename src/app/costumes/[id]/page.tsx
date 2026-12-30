import { AppNav } from "@/components/AppNav";
import { CostumePrintClient } from "@/components/CostumePrintClient";
import { requireManagerPage } from "@/lib/auth/manager";

type Props = { params: Promise<{ id: string }> };

/** Printable costume fiche + ordre d’assemblage. */
export default async function CostumeDetailPage({ params }: Props) {
  const { id } = await params;
  await requireManagerPage(`/costumes/${id}`);
  return (
    <>
      <div className="print:hidden">
        <AppNav />
      </div>
      <CostumePrintClient costumeId={id} />
    </>
  );
}
