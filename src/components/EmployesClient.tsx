"use client";

import { useCallback, useEffect, useState } from "react";
import { Button, Field, PageShell, TextInput } from "@/components/ui";

type Employe = {
  user_id: string;
  email: string;
  role: string;
};

export function EmployesClient() {
  const [employes, setEmployes] = useState<Employe[]>([]);
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    const res = await fetch("/api/admin/employes");
    const data = (await res.json()) as {
      ok: boolean;
      message?: string;
      employes?: Employe[];
    };
    if (!res.ok || !data.ok) {
      setError(data.message ?? "Impossible de charger les employés.");
      setEmployes([]);
      return;
    }
    setEmployes(data.employes ?? []);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function invite(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    setError(null);
    try {
      const res = await fetch("/api/admin/employes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = (await res.json()) as { ok: boolean; message?: string };
      if (!res.ok || !data.ok) {
        setError(data.message ?? "Invitation impossible.");
        return;
      }
      setMessage(data.message ?? "Invitation enregistrée.");
      setEmail("");
    } catch {
      setError("Erreur réseau.");
    } finally {
      setBusy(false);
    }
  }

  async function remove(userId: string) {
    setError(null);
    const res = await fetch(
      `/api/admin/employes?user_id=${encodeURIComponent(userId)}`,
      { method: "DELETE" },
    );
    const data = (await res.json()) as { ok: boolean; message?: string };
    if (!res.ok || !data.ok) {
      setError(data.message ?? "Suppression impossible.");
      return;
    }
    await load();
  }

  return (
    <PageShell
      title="Gérer les employés"
      description="Seul l’administrateur peut inviter ou retirer un gestionnaire."
    >
      {error ? (
        <p className="mb-4 rounded-md bg-red-50 px-3 py-2 text-sm text-red-800">
          {error}
        </p>
      ) : null}
      {message ? (
        <p className="mb-4 rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
          {message}
        </p>
      ) : null}

      <ul className="mb-8 divide-y divide-zinc-200 border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
        {employes.length === 0 ? (
          <li className="px-3 py-3 text-sm text-zinc-500">Aucun employé.</li>
        ) : (
          employes.map((employe) => (
            <li
              key={employe.user_id}
              className="flex flex-wrap items-center justify-between gap-3 px-3 py-3"
            >
              <div>
                <p className="font-medium">{employe.email}</p>
                <p className="text-xs text-zinc-500">
                  {employe.role === "admin" ? "Administrateur" : "Gestionnaire"}
                </p>
              </div>
              {employe.role === "admin" ? null : (
                <Button
                  type="button"
                  variant="danger"
                  onClick={() => void remove(employe.user_id)}
                >
                  Supprimer
                </Button>
              )}
            </li>
          ))
        )}
      </ul>

      <form onSubmit={invite} className="flex max-w-xl flex-col gap-3 sm:flex-row sm:items-end">
        <div className="flex-1">
          <Field label="Courriel">
            <TextInput
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="employe@exemple.com"
            />
          </Field>
        </div>
        <Button type="submit" disabled={busy}>
          Inviter
        </Button>
      </form>
    </PageShell>
  );
}
