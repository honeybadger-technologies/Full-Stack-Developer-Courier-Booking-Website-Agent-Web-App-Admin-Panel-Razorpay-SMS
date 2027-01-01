"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { confirmCheckoutAction, confirmMockPaymentAction, startCheckoutAction } from "../actions";

type RazorpayResponse = { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string };
type RazorpayInstance = { open: () => void; on: (event: string, cb: (r: { error?: { description?: string } }) => void) => void };
declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => RazorpayInstance;
  }
}

function loadCheckoutScript(): Promise<void> {
  if (window.Razorpay) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("Could not load Razorpay"));
    document.body.appendChild(s);
  });
}

export function PayButton({
  paymentId,
  label,
  brand,
  description,
  prefill,
  successUrl,
}: {
  paymentId: string;
  label: string;
  brand: string;
  description: string;
  prefill: { name: string; email: string; contact: string };
  successUrl: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [mock, setMock] = useState(false);

  async function pay() {
    setBusy(true);
    setError("");
    const session = await startCheckoutAction(paymentId);
    if ("error" in session) {
      setError(session.error);
      setBusy(false);
      return;
    }
    if (session.mode === "mock") {
      setMock(true);
      setBusy(false);
      return;
    }
    try {
      await loadCheckoutScript();
    } catch {
      setError("Could not load the payment window. Check your connection and try again.");
      setBusy(false);
      return;
    }
    const rzp = new window.Razorpay!({
      key: session.keyId,
      order_id: session.razorpayOrderId,
      amount: session.amountPaise,
      currency: "INR",
      name: brand,
      description,
      prefill,
      theme: { color: "#165a94" },
      handler: async (response: RazorpayResponse) => {
        const res = await confirmCheckoutAction(paymentId, response);
        if (res.ok) router.push(successUrl);
        else {
          setError(res.error ?? "Payment could not be verified");
          setBusy(false);
        }
      },
      modal: { ondismiss: () => setBusy(false) },
    });
    rzp.on("payment.failed", (r) => {
      setError(r.error?.description ?? "Payment failed. Please try again.");
      setBusy(false);
    });
    rzp.open();
  }

  async function simulate() {
    setBusy(true);
    const res = await confirmMockPaymentAction(paymentId);
    if (res.ok) router.push(successUrl);
    else {
      setError("Simulated payment failed");
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3">
      {!mock ? (
        <button className="btn-primary w-full py-3 text-base" onClick={pay} disabled={busy}>
          {busy ? "Opening payment…" : label}
        </button>
      ) : (
        <div className="space-y-2 rounded-lg border border-dashed border-amber-400 bg-amber-50 p-4">
          <p className="text-sm text-amber-900">Test mode: payments are simulated (PAYMENTS_MODE=mock).</p>
          <button className="btn-primary w-full" onClick={simulate} disabled={busy}>Simulate successful payment</button>
        </div>
      )}
      <p className="text-center text-xs text-slate-500">UPI, cards and net banking via Razorpay</p>
      {error && <p role="alert" className="field-error text-center">{error}</p>}
    </div>
  );
}
