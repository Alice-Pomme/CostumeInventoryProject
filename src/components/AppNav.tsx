"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Shirt } from "lucide-react";
import { panierCount, readPanier } from "@/lib/commande-panier";

type SessionInfo = {
  manager: boolean;
  admin: boolean;
};

const customerLinks = [
  { href: "/commande", label: "Catalogue" },
  { href: "/commande/panier", label: "Panier", panier: true },
];

const managerLinks = [
  { href: "/pieces", label: "Pièces" },
  { href: "/costumes", label: "Costumes" },
  { href: "/commandes", label: "Commandes" },
  { href: "/admin", label: "Admin" },
];

export function AppNav() {
  const [session, setSession] = useState<SessionInfo>({
    manager: false,
    admin: false,
  });
  const [count, setCount] = useState(0);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/auth/session")
      .then((res) => res.json())
      .then((data: { manager?: boolean; admin?: boolean }) => {
        if (!cancelled) {
          setSession({
            manager: Boolean(data.manager),
            admin: Boolean(data.admin),
          });
        }
      })
      .catch(() => {
        if (!cancelled) setSession({ manager: false, admin: false });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const refresh = () => setCount(panierCount(readPanier()));
    refresh();
    window.addEventListener("commande-panier-changed", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener("commande-panier-changed", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);

  const links = session.manager
    ? [...customerLinks, ...managerLinks]
    : customerLinks;

  return (
    <header className="border-b border-zinc-200 bg-white/80 backdrop-blur print:hidden dark:border-zinc-800 dark:bg-zinc-950/80">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
        <Link
          href="/commande"
          className="flex items-center gap-2 text-zinc-900 dark:text-zinc-50"
        >
          <Shirt className="h-5 w-5" aria-hidden />
          <span className="font-semibold tracking-tight">Costumes</span>
        </Link>
        <nav className="flex flex-wrap items-center gap-1 text-sm">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="rounded-md px-3 py-1.5 text-zinc-600 transition hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-zinc-50"
            >
              {"panier" in link && link.panier
                ? `Panier (${count})`
                : link.label}
            </Link>
          ))}
          {session.admin ? (
            <Link
              href="/admin/employes"
              className="rounded-md px-3 py-1.5 text-zinc-600 transition hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-zinc-50"
            >
              Employés
            </Link>
          ) : null}
          {session.manager ? (
            <form action="/api/auth/logout" method="post">
              <button
                type="submit"
                className="rounded-md px-3 py-1.5 text-zinc-600 transition hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-zinc-50"
              >
                Déconnexion
              </button>
            </form>
          ) : (
            <Link
              href="/connexion"
              className="rounded-md px-3 py-1.5 text-zinc-600 transition hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-zinc-50"
            >
              Connexion
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}
