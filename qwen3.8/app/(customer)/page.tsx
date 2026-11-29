"use client";
// The customer landing page: a price calculator. Pick a destination + weight, see the price
// (base postage + margin, incl. GST at booking), and a link to book. Mobile-first.

import { useState } from "react";
import { Money } from "@/lib/ui/kit";
import { toRupees } from "@/lib/money/money";

const COUNTRIES = [
  ["US", "United States"],
  ["GB", "United Kingdom"],
  ["AE", "United Arab Emirates"],
  ["SA", "Saudi Arabia"],
  ["SG", "Singapore"],
  ["AU", "Australia"],
  ["CA", "Canada"],
  ["DE", "Germany"],
  ["FR", "France"],
  ["JP", "Japan"]
];

export default function Home() {
  const [country, setCountry] = useState("US");
  const [weight, setWeight] = useState("0.5");
  const [price, setPrice] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function calc() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/quote?country=${country}&weight=${encodeURIComponent(weight)}`);
      const json = await res.json();
      if (!json.ok) {
        setError(json.message ?? "Could not price that parcel");
        setPrice(null);
        return;
      }
      setPrice(json.quote.totalPaise);
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid">
      <div>
        <h1>Send a parcel across the world</h1>
        <p className="muted">
          One price up front. Pay online. We collect from your door and ship it for you. Track every
          step with a single link.
        </p>
      </div>

      <div className="card">
        <h3>Estimate your price</h3>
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
          <input type="number" step="0.1" min="0.1" value={weight} onChange={(e) => setWeight(e.target.value)} />
        </label>
        <button className="btn" onClick={calc} disabled={busy}>
          {busy ? "Calculating…" : "Get price"}
        </button>

        {price !== null && (
          <p>
            Total: <strong><Money paise={price} /></strong>
            <br />
            <a href={`/book?country=${country}&weight=${weight}`}>Book this parcel →</a>
          </p>
        )}
        {error && <p style={{ color: "crimson" }}>{error}</p>}
        <p className="muted">
          {toRupees(0)} — GST is added at checkout. Final price is confirmed when your parcel is
          weighed at pickup.
        </p>
      </div>

      <p className="muted">
        Already have an account? <a href="/dashboard">View your parcels</a> · <a href="/agent/login">Agent sign-in</a> ·{" "}
        <a href="/admin/login">Admin</a>
      </p>
    </div>
  );
}
