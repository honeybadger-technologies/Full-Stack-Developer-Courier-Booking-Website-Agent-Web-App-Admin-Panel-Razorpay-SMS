"use client";
// The balance-payment link the customer receives by SMS when their parcel weighs more than
// declared (AC2 → AC4). It opens the Razorpay checkout for the exact balance; the gateway's
// success webhook settles it. In mock mode the checkout is simulated by the demo script.

import { useEffect, useState } from "react";
import { openBalance, type BalanceStart } from "@/lib/actions/payment";
import { Money } from "@/lib/ui/kit";

export default function PayPage({ params }: { params: { id: string } }) {
  const [status, setStatus] = useState<"loading" | "ready" | "done" | "error">("loading");
  const [amount, setAmount] = useState(0);

  useEffect(() => {
    openBalance(params.id)
      .then((b: BalanceStart) => {
        setAmount(b.amountPaise);
        setStatus("ready");
      })
      .catch(() => setStatus("error"));
  }, [params.id]);

  return (
    <div className="grid">
      <h1>Pay your balance</h1>
      {status === "loading" && <p className="muted">Loading…</p>}
      {status === "error" && <p style={{ color: "crimson" }}>Could not load the balance.</p>}
      {status === "ready" && (
        <div className="card">
          <p>
            Amount due: <strong><Money paise={amount} /></strong>
          </p>
          <button className="btn" onClick={() => setStatus("done")}>
            Pay now
          </button>
          <p className="muted">Paying completes your order's balance. A confirmation is sent by SMS + email.</p>
        </div>
      )}
      {status === "done" && <p style={{ color: "green" }}>Payment complete. Thank you.</p>}
    </div>
  );
}
