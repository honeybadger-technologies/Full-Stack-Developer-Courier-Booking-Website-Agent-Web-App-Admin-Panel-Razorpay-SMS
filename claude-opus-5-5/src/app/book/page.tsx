import Link from "next/link";
import { PageHeader } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { pickupDates } from "@/lib/domain/pickup";
import { getCountries, getSettings } from "@/lib/services/catalogue";
import { creditBalance, senderDefaults } from "@/lib/services/customers";
import { BookingForm } from "./booking-form";

export const metadata = { title: "Book a parcel" };

export default async function BookPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const profile = await requireRole(["customer"], "/book");
  const sp = await searchParams;
  const [countries, settings, credit] = await Promise.all([getCountries(), getSettings(), creditBalance(profile.id)]);
  const weight = Number(sp.weight);
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Book a parcel">
        <Link href="/book/bulk" className="btn-secondary">Upload an Excel sheet instead</Link>
      </PageHeader>
      <BookingForm
        countries={countries.map(({ code, name }) => ({ code, name }))}
        dates={pickupDates(new Date(), settings.pickup_cutoff_hour)}
        creditPaise={credit}
        defaults={{
          sender: senderDefaults(profile),
          country: countries.some((c) => c.code === sp.country) ? sp.country! : "",
          weightG: Number.isInteger(weight) && weight > 0 ? weight : null,
          service: sp.service ?? "",
        }}
      />
    </div>
  );
}
