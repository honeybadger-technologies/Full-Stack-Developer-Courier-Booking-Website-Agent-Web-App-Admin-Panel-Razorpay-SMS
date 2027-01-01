import { PageHeader } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { pickupDates } from "@/lib/domain/pickup";
import { getSettings } from "@/lib/services/catalogue";
import { creditBalance, senderDefaults } from "@/lib/services/customers";
import { BulkUpload } from "./bulk-upload";

export const metadata = { title: "Bulk booking" };

export default async function BulkPage() {
  const profile = await requireRole(["customer"], "/book/bulk");
  const [settings, credit] = await Promise.all([getSettings(), creditBalance(profile.id)]);
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title="Book many parcels" />
      <BulkUpload dates={pickupDates(new Date(), settings.pickup_cutoff_hour)} defaults={senderDefaults(profile)} creditPaise={credit} />
    </div>
  );
}
