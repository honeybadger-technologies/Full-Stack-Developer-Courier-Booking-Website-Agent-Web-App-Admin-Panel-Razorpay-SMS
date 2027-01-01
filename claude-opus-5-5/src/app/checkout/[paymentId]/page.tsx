import Link from "next/link";
import { notFound } from "next/navigation";
import { Money, Notice } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { publicEnv } from "@/lib/env";
import { getPayment, paymentOrders } from "@/lib/services/payments";
import { PayButton } from "./pay-button";

export const metadata = { title: "Payment" };

export default async function CheckoutPage({ params }: { params: Promise<{ paymentId: string }> }) {
  const { paymentId } = await params;
  const profile = await requireRole(["customer"], `/checkout/${paymentId}`);
  const payment = await getPayment(paymentId);
  if (!payment || payment.customer_id !== profile.id) notFound();
  const orders = await paymentOrders(payment.id);
  const isBalance = payment.kind === "balance";

  return (
    <div className="mx-auto max-w-lg space-y-6">
      <h1>{isBalance ? "Pay balance" : "Payment"}</h1>
      {payment.status === "paid" && (
        <Notice tone="success">
          This payment is complete. <Link href="/account" className="link">View your bookings</Link>
        </Notice>
      )}
      {payment.status === "cancelled" && <Notice tone="warning">This payment request has been replaced. Check your account for the latest amount due.</Notice>}

      <div className="card space-y-3">
        {isBalance && <p className="text-sm text-slate-600">Your parcel weighed more than declared at pickup. This covers the difference.</p>}
        <ul className="divide-y divide-slate-100">
          {orders.map((o) => (
            <li key={o.id} className="flex justify-between gap-3 py-2 text-sm">
              <span>
                <span className="font-mono font-semibold">{o.code}</span> to {o.receiver_name}, {o.country_code}
              </span>
              <Money paise={o.allocated_paise} />
            </li>
          ))}
        </ul>
        <div className="flex justify-between border-t border-slate-200 pt-3 text-lg font-bold">
          <span>Total</span>
          <Money paise={payment.amount_paise} />
        </div>
      </div>

      {payment.status === "created" && payment.payment_link_url && (
        <a href={payment.payment_link_url} className="btn-primary w-full py-3 text-base">Pay now</a>
      )}
      {payment.status === "created" && !payment.payment_link_url && (
        <PayButton
          paymentId={payment.id}
          label={`Pay ${new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(payment.amount_paise / 100)}`}
          brand={publicEnv.brandName()}
          description={orders.length === 1 ? `Parcel ${orders[0].code}` : `${orders.length} parcels`}
          prefill={{ name: profile.full_name, email: profile.email, contact: profile.phone }}
          successUrl={orders.length === 1 ? `/account/orders/${orders[0].id}?paid=1` : "/account?paid=1"}
        />
      )}
    </div>
  );
}
