import { cookies } from "next/headers";
import { AppNav } from "@/components/AppNav";
import { CommandeConfirmationClient } from "@/components/CommandeConfirmationClient";
import {
  parseRentalDates,
  RENTAL_DATES_COOKIE,
} from "@/lib/rental-dates";

export const dynamic = "force-dynamic";

export default async function CommandeConfirmationPage() {
  const jar = await cookies();
  parseRentalDates(jar.get(RENTAL_DATES_COOKIE)?.value ?? null);
  return (
    <>
      <AppNav />
      <CommandeConfirmationClient />
    </>
  );
}
