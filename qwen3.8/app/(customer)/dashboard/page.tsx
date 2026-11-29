"use client";
// The customer's account: their orders (RLS-scoped to them), each with its status and a link to
// the branded tracker + a downloadable invoice. Booking history lives here.

import { useState, useEffect } from "react";
import { myOrders } from "@/lib/actions/booking";
import { StatusBadge, Money } from "@/lib/ui/kit";
import type { Order } from "@/lib/domain/model";

export default function Dashboard() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    myOrders()
      .then((o) => setOrders(o as Order[]))
      .catch((e) => setError(e instanceof Error ? e.message : "could not load orders"))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="grid">
      <h1>Your parcels</h1>
      <p>
        <a className="btn" href="/book">
          Book a new parcel
        </a>
      </p>
      {loading && <p className="muted">Loading…</p>}
      {error && <p style={{ color: "crimson" }}>{error}</p>}
      {orders.length === 0 && !loading && <p className="muted">No orders yet.</p>}

      {orders.map((o) => (
        <div className="card" key={o.id}>
          <div className="row spread">
            <strong>{o.ref}</strong>
            <StatusBadge status={o.status} />
          </div>
          <p className="muted">
            {o.parcels.length} parcel(s) · <Money paise={o.parcels.reduce((s, p) => s + p.quote.totalPaise, 0)} />
          </p>
          <div className="row">
            <a className="btn secondary" href={`/track/${o.ref}`}>
              Track
            </a>
            <a className="btn secondary" href={`/invoice/${o.ref}`}>
              Invoice
            </a>
          </div>
        </div>
      ))}
    </div>
  );
}
