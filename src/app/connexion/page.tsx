import { Suspense } from "react";
import { ConnexionForm } from "@/components/ConnexionForm";
import { AppNav } from "@/components/AppNav";
import { PageShell } from "@/components/ui";

export default function ConnexionPage() {
  return (
    <>
      <AppNav />
      <PageShell
        title="Connexion"
        description="Entrez votre courriel et votre mot de passe."
      >
        <Suspense fallback={<p className="text-sm text-zinc-500">Chargement…</p>}>
          <ConnexionForm />
        </Suspense>
      </PageShell>
    </>
  );
}
