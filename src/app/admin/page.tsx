import { redirect } from "next/navigation";
import { requireManagerPage } from "@/lib/auth/manager";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  await requireManagerPage("/commandes");
  redirect("/commandes");
}