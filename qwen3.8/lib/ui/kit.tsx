"use client";
// A minimal UI kit: enough primitives for the three areas without a framework. Mobile-first,
// themed by the CSS variables in globals.css so the client can reskin via env without touching
// components.

import type { ReactNode } from "react";

export function Card({ children, title }: { children: ReactNode; title?: string }) {
  return (
    <div className="card">
      {title ? <h3 style={{ marginTop: 0 }}>{title}</h3> : null}
      {children}
    </div>
  );
}

export function Pill({ children }: { children: ReactNode }) {
  return <span className="pill">{children}</span>;
}

export function Money({ paise }: { paise: number }) {
  // rupees with two decimals, en-IN.
  return <span>₹{(paise / 100).toFixed(2)}</span>;
}

export function Field({
  label,
  children
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  );
}

// A status pill that reads the internal lifecycle state as customer-safe language.
export function StatusBadge({ status }: { status: string }) {
  const label: Record<string, string> = {
    quoted: "Quote ready",
    paid: "Paid",
    scheduled: "Pickup scheduled",
    picked_up: "Picked up",
    at_office: "At post office",
    shipped: "Shipped",
    in_transit: "In transit",
    delivered: "Delivered",
    cancelled: "Cancelled"
  };
  return <Pill>{label[status] ?? status}</Pill>;
}
