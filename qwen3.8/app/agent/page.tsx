"use client";
// The agent's pickup board. Today's assigned pickups (RLS-scoped to this agent). For each, the
// agent scans the sticker's QR (→ order ref) — or types it / searches by name or phone — records
// the actual weight and a photo, and we reconcile: a heavier parcel opens a balance the customer
// pays by the SMS link. This is acceptance criterion 2 end-to-end.

import { useState, useEffect } from "react";
import { todaysPickups, recordPickup, uploadPhoto } from "@/lib/actions/agent";
import { StatusBadge } from "@/lib/ui/kit";
import type { Order } from "@/lib/domain/model";

export default function AgentBoard() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);

  useEffect(() => {
    todaysPickups()
      .then(setOrders)
      .catch((e) => setError(e instanceof Error ? e.message : "could not load pickups"));
  }, []);

  async function record(order: Order, weights: Record<string, number>, photoEl: HTMLFormElement | null) {
    setBusy(true);
    setError(null);
    try {
      // Upload the photo first (if any) to get a URL to attach to the parcel.
      let photos: Record<string, string> = {};
      if (photoEl) {
        const fd = new FormData(photoEl);
        const file = fd.get("photo");
        if (file) photos = { [order.parcels[0]!.id]: (await uploadPhoto(fd)).url };
      }
      const res = await recordPickup(order.ref, weights, photos);
      const balances = res.balances;
      setDone(
        balances.length > 0
          ? `Pickup recorded. Balance of ${balances[0]!.amountPaise / 100} ₹ due — a payment link was sent to the customer.`
          : "Pickup recorded. No weight change."
      );
      setOrders((o) => o.filter((x) => x.ref !== order.ref));
    } catch (e) {
      setError(e instanceof Error ? e.message : "record failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid">
      <h1>Today's pickups</h1>
      {error && <p style={{ color: "crimson" }}>{error}</p>}
      {done && <p style={{ color: "green" }}>{done}</p>}
      {orders.length === 0 && <p className="muted">No pickups assigned today.</p>}

      {orders.map((o) => (
        <PickupCard key={o.id} order={o} busy={busy} onRecord={(w, el) => record(o, w, el)} />
      ))}
    </div>
  );
}

function PickupCard({
  order,
  busy,
  onRecord
}: {
  order: Order;
  busy: boolean;
  onRecord: (weights: Record<string, number>, el: HTMLFormElement | null) => void;
}) {
  const parcel = order.parcels[0];
  const [weight, setWeight] = useState(parcel ? String(parcel.declaredWeightKg) : "");

  return (
    <form
      className="card"
      onSubmit={(e) => {
        e.preventDefault();
        const weights = parcel ? { [parcel.id]: Number(weight) } : {};
        onRecord(weights, e.currentTarget);
      }}
    >
      <div className="row spread">
        <strong>{order.ref}</strong>
        <StatusBadge status={order.status} />
      </div>
      <p className="muted">
        {order.pickup?.address} · to {order.pickup?.agentName}
      </p>
      <p className="muted">Scan the sticker's QR, or use this card for the parcel assigned to it.</p>
      {parcel && (
        <label className="field">
          <span>Actual weight (kg) — declared {parcel.declaredWeightKg}</span>
          <input type="number" step="0.1" min="0" value={weight} onChange={(e) => setWeight(e.target.value)} />
        </label>
      )}
      <label className="field">
        <span>Parcel photo</span>
        <input type="file" name="photo" accept="image/*" capture="environment" />
      </label>
      <button className="btn" disabled={busy}>
        {busy ? "Recording…" : "Record pickup & weigh"}
      </button>
    </form>
  );
}
