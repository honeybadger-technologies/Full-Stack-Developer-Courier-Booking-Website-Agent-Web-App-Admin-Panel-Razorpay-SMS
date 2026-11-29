"use client";
// The admin board: per-order controls to ship (record the India Post tracking number), deliver,
// and record a manual payment, plus a global reconcile. Mutations are server actions; the board
// re-renders from the result. Money is shown in rupees; the underlying amounts are integer paise.

import { useState } from "react";
import { shipOrder, deliverOrder, recordManualPayment, runReconcile } from "@/lib/actions/admin";
import { StatusBadge, Money } from "@/lib/ui/kit";
import type { Order } from "@/lib/domain/model";
import type { Discrepancy } from "@/lib/razorpay/reconcile";

export function AdminBoard({ orders }: { orders: Order[] }) {
  const [msg, setMsg] = useState<string | null>(null);
  const [recon, setRecon] = useState<Discrepancy[] | null>(null);

  async function reconcile() {
    setRecon(await runReconcile());
  }

  return (
    <div className="grid">
      <div className="row spread">
        <h1>Orders</h1>
        <a className="btn secondary" href="/admin/rates">
          Rates & margin
        </a>
      </div>

      <button className="btn secondary" onClick={reconcile}>
        Reconcile ledger vs gateway
      </button>
      {recon && (
        <div className="card">
          <h3>Reconciliation</h3>
          {recon.length === 0 ? (
            <p style={{ color: "green" }}>No discrepancies — every online payment matches the gateway.</p>
          ) : (
            <ul>
              {recon.map((d, i) => (
                <li key={i}>
                  <strong>{d.kind}</strong> — {d.orderId ?? d.gatewayPaymentId ?? "?"}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {msg && <p style={{ color: "green" }}>{msg}</p>}
      {orders.length === 0 && <p className="muted">No orders yet.</p>}

      {orders.map((o) => (
        <OrderCard key={o.id} order={o} setMsg={setMsg} />
      ))}
    </div>
  );
}

function OrderCard({ order, setMsg }: { order: Order; setMsg: (m: string) => void }) {
  const [tracking, setTracking] = useState("");
  const [busy, setBusy] = useState(false);

  async function ship() {
    setBusy(true);
    const number = tracking.trim() || order.parcels[0]?.indiaPostTrackingNumber || "INDPOST-000";
    await shipOrder(order.ref, number);
    setBusy(false);
    setMsg(`Shipped ${order.ref} with ${number}`);
  }
  async function deliver() {
    setBusy(true);
    await deliverOrder(order.ref);
    setBusy(false);
    setMsg(`Marked ${order.ref} delivered`);
  }
  async function cash() {
    const amount = Number(prompt("Amount received (₹)"));
    if (!Number.isFinite(amount) || amount <= 0) return;
    await recordManualPayment(order.ref, "cash", Math.round(amount * 100));
    setMsg(`Recorded ₹${amount} cash on ${order.ref}`);
  }

  const total = order.parcels.reduce((s, p) => s + p.quote.totalPaise, 0);

  return (
    <div className="card">
      <div className="row spread">
        <strong>{order.ref}</strong>
        <StatusBadge status={order.status} />
      </div>
      <p className="muted">
        {order.parcels.length} parcel(s) · <Money paise={total} /> · pickup {order.pickup?.agentName ?? "unassigned"}
      </p>
      <div className="row">
        <input
          placeholder="India Post tracking #"
          value={tracking}
          onChange={(e) => setTracking(e.target.value)}
          style={{ flex: 1 }}
        />
        <button className="btn" onClick={ship} disabled={busy}>
          Ship
        </button>
        <button className="btn secondary" onClick={deliver} disabled={busy}>
          Deliver
        </button>
        <button className="btn secondary" onClick={cash} disabled={busy}>
          Cash
        </button>
        <a className="btn secondary" href={`/admin/orders/${order.ref}`}>
          Sticker & PDFs
        </a>
      </div>
    </div>
  );
}
