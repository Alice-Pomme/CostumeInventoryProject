import { Suspense } from "react";
import { ConnexionForm } from "@/components/ConnexionForm";
import { AppNav } from "@/components/AppNav";
import { PageShell } from "@/components/ui";

export default function ConnexionPage() {
  return (
    <>
      <AppNav />
      <PageShell
        title="Connexion gestionnaire"
        description="Réservée aux gestionnaires. Les clients n’ont pas de compte."
      >
        <Suspense fallback={<p className="text-sm text-zinc-500">Chargement…</p>}>
          <ConnexionForm />
        </Suspense>
      </PageShell>
    </>
  );
}
