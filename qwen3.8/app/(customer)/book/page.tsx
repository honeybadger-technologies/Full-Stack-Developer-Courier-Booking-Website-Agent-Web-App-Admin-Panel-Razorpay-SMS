"use client";
// The customer booking flow (AC1). Collect a parcel (receiver + destination + weight + contents)
// and a pickup, call startBooking to create the order + the Razorpay order, then drive the Razorpay
// Checkout widget. On success the gateway webhook settles the payment (→ "booked"). In mock mode
// (no live key) the checkout is simulated so the flow runs end-to-end without an account.

import { useState } from "react";
import { startBooking, type CheckoutStart } from "@/lib/actions/booking";
import { Money } from "@/lib/ui/kit";

const COUNTRIES = [
  ["US", "United States"],
  ["GB", "United Kingdom"],
  ["AE", "United Arab Emirates"],
  ["SA", "Saudi Arabia"],
  ["SG", "Singapore"],
  ["AU", "Australia"]
];

declare global {
  interface Window {
    Razorpay?: {
      open(options: Record<string, unknown>): { on: (event: string, cb: (r: {razorpay_payment_id: string}) => void) => void };
    };
  }
}

export default function BookPage() {
  const [country, setCountry] = useState("US");
  const [weight, setWeight] = useState("0.5");
  const [contents, setContents] = useState("");
  const [receiverName, setReceiverName] = useState("");
  const [receiverPhone, setReceiverPhone] = useState("");
  const [receiverAddress, setReceiverAddress] = useState("");
  const [pickupAddress, setPickupAddress] = useState("");
  const [pickupAt, setPickupAt] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      // startBooking enforces auth server-side; an unauthenticated call throws "authentication
      // required", which we surface as a redirect to sign-in.
      const res: CheckoutStart = await startBooking({
        parcels: [
          {
            destinationCountry: country,
            declaredWeightKg: Number(weight),
            contents: contents || "Documents",
            receiver: { name: receiverName, phone: receiverPhone, address: receiverAddress }
          }
        ],
        pickup: { scheduledFor: pickupAt || new Date(Date.now() + 86400000).toISOString(), address: pickupAddress }
      });
      await payWithRazorpay(res);
      setDone(`Order ${res.orderRef} created. Total ${new Intl.NumberFormat("en-IN").format(res.amountPaise / 100)} ₹`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Booking failed");
    } finally {
      setBusy(false);
    }
  }

  async function payWithRazorpay(res: CheckoutStart) {
    // In mock mode there is no live key; the gateway webhook is simulated by the demo script.
    if (res.keyId === "mock" || !res.keyId.startsWith("rzp_")) return;
    await loadCheckoutScript();
    const rzp = new (window.Razorpay as unknown as {
      new (o: Record<string, unknown>): { open: (cb: () => void) => void };
    })({
      key: res.keyId,
      amount: res.amountPaise,
      currency: "INR",
      order_id: res.razorpayOrderId,
      name: "Brand Courier",
      handler: () => window.location.assign(`/dashboard`)
    });
    rzp.open(() => {});
  }

  return (
    <div className="grid">
      <h1>Book a parcel</h1>
      {error && <p style={{ color: "crimson" }}>{error}</p>}
      {done && <p style={{ color: "green" }}>{done}</p>}

      <div className="card">
        <label className="field">
          <span>Destination</span>
          <select value={country} onChange={(e) => setCountry(e.target.value)}>
            {COUNTRIES.map(([code, name]) => (
              <option key={code} value={code}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Weight (kg)</span>
          <input type="number" step="0.1" value={weight} onChange={(e) => setWeight(e.target.value)} />
        </label>
        <label className="field">
          <span>Contents</span>
          <input value={contents} onChange={(e) => setContents(e.target.value)} placeholder="e.g. Books, 1 kg" />
        </label>
      </div>

      <div className="card">
        <h3>Receiver</h3>
        <label className="field">
          <span>Name</span>
          <input value={receiverName} onChange={(e) => setReceiverName(e.target.value)} />
        </label>
        <label className="field">
          <span>Phone</span>
          <input value={receiverPhone} onChange={(e) => setReceiverPhone(e.target.value)} placeholder="+91…" />
        </label>
        <label className="field">
          <span>Address</span>
          <textarea value={receiverAddress} onChange={(e) => setReceiverAddress(e.target.value)} />
        </label>
      </div>

      <div className="card">
        <h3>Pickup</h3>
        <label className="field">
          <span>Address</span>
          <input value={pickupAddress} onChange={(e) => setPickupAddress(e.target.value)} />
        </label>
        <label className="field">
          <span>When</span>
          <input type="datetime-local" value={pickupAt} onChange={(e) => setPickupAt(e.target.value)} />
        </label>
      </div>

      <button className="btn" onClick={submit} disabled={busy}>
        {busy ? "Creating order…" : "Book & pay"}
      </button>
      <p className="muted">
        <Money paise={0} /> — final price is confirmed when your parcel is weighed at pickup.
      </p>
    </div>
  );
}

let scriptPromise: Promise<void> | null = null;
function loadCheckoutScript(): Promise<void> {
  if (window.Razorpay) return Promise.resolve();
  if (scriptPromise) return scriptPromise;
  scriptPromise = new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("could not load Razorpay checkout"));
    document.body.appendChild(s);
  });
  return scriptPromise;
}
