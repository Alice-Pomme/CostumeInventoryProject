import { cookies } from "next/headers";
import { AppNav } from "@/components/AppNav";
import { CommandeDetailClient } from "@/components/CommandeDetailClient";
import {
  parseRentalDates,
  RENTAL_DATES_COOKIE,
} from "@/lib/rental-dates";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }> };

export default async function CommandeCostumePage({ params }: Props) {
  const { id } = await params;
  const jar = await cookies();
  const initialDates = parseRentalDates(
    jar.get(RENTAL_DATES_COOKIE)?.value ?? null,
  );

  return (
    <>
      <AppNav />
      <CommandeDetailClient costumeId={id} initialDates={initialDates} />
    </>
  );
}
