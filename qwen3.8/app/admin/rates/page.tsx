"use client";
// The rate table + margin editor. The admin sets the India Post base per weight band and the
// margin (flat or %, with a per-country override). Changes are read live by the price calculator
// and booking, so a new rate is effective immediately. Money is entered in rupees and stored in
// paise.

import { useState } from "react";
import { setRateSlab, setMargin } from "@/lib/actions/admin";

export default function RatesPage() {
  const [country, setCountry] = useState("US");
  const [upTo, setUpTo] = useState("1");
  const [rupees, setRupees] = useState("500");
  const [marginMode, setMarginMode] = useState<"percent" | "flat">("percent");
  const [marginVal, setMarginVal] = useState("20"); // % or rupees depending on mode
  const [msg, setMsg] = useState<string | null>(null);

  async function saveSlab() {
    await setRateSlab(country.toUpperCase(), Number(upTo), Math.round(Number(rupees) * 100));
    setMsg(`Saved ${country} up to ${upTo}kg @ ₹${rupees}`);
  }
  async function saveMargin() {
    await setMargin(
      marginMode === "percent"
        ? { mode: "percent", bps: Math.round(Number(marginVal) * 100) }
        : { mode: "flat", amountPaise: Math.round(Number(marginVal) * 100) }
    );
    setMsg(`Margin set to ${marginMode} ${marginVal}`);
  }

  return (
    <div className="grid">
      <h1>Rates & margin</h1>
      {msg && <p style={{ color: "green" }}>{msg}</p>}

      <div className="card">
        <h3>Add / update a weight band</h3>
        <label className="field">
          <span>Country code</span>
          <input value={country} onChange={(e) => setCountry(e.target.value)} />
        </label>
        <label className="field">
          <span>Up to (kg)</span>
          <input type="number" step="0.1" value={upTo} onChange={(e) => setUpTo(e.target.value)} />
        </label>
        <label className="field">
          <span>Base rate (₹)</span>
          <input type="number" value={rupees} onChange={(e) => setRupees(e.target.value)} />
        </label>
        <button className="btn" onClick={saveSlab}>
          Save band
        </button>
      </div>

      <div className="card">
        <h3>Margin</h3>
        <label className="field">
          <span>Mode</span>
          <select value={marginMode} onChange={(e) => setMarginMode(e.target.value as "percent" | "flat")}>
            <option value="percent">Percent of base</option>
            <option value="flat">Flat per parcel</option>
          </select>
        </label>
        <label className="field">
          <span>{marginMode === "percent" ? "Percent (%)" : "Amount (₹)"}</span>
          <input type="number" value={marginVal} onChange={(e) => setMarginVal(e.target.value)} />
        </label>
        <button className="btn" onClick={saveMargin}>
          Save margin
        </button>
      </div>

      <p>
        <a href="/admin">← Back to orders</a>
      </p>
    </div>
  );
}
