import { cookies } from "next/headers";
import { AppNav } from "@/components/AppNav";
import { CommandePanierClient } from "@/components/CommandePanierClient";
import {
  parseRentalDates,
  RENTAL_DATES_COOKIE,
} from "@/lib/rental-dates";

export const dynamic = "force-dynamic";

export default async function CommandePanierPage() {
  const jar = await cookies();
  const initialDates = parseRentalDates(
    jar.get(RENTAL_DATES_COOKIE)?.value ?? null,
  );

  return (
    <>
      <AppNav />
      <CommandePanierClient initialDates={initialDates} />
    </>
  );
}
