import { AppNav } from "@/components/AppNav";
import { PiecesClient } from "@/components/PiecesClient";
import { PageShell } from "@/components/ui";
import { requireManagerPage } from "@/lib/auth/manager";

export const dynamic = "force-dynamic";

/**
 * Data loads in the browser via GET /api/pieces.
 * force-dynamic avoids a stale static shell after photo-field publishes.
 */
export default async function PiecesPage() {
  await requireManagerPage("/pieces");
  return (
    <>
      <AppNav />
      <PageShell
        title="Pièces"
        description="Inventaire des pièces : nom, catégorie, couleur, stock, photo et notes."
      >
        <PiecesClient />
      </PageShell>
    </>
  );
}
