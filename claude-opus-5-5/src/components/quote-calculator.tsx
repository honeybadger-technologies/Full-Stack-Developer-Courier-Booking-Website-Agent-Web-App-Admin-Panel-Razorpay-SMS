"use client";
import Link from "next/link";
import { useState, useTransition } from "react";
import { getQuote, type QuoteView } from "@/app/actions/quote";
import { formatINR, formatWeight } from "@/lib/domain/format";

export function QuoteCalculator({ countries }: { countries: { code: string; name: string }[] }) {
  const [country, setCountry] = useState("");
  const [kg, setKg] = useState("");
  const [result, setResult] = useState<QuoteView | null>(null);
  const [pending, start] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const grams = Math.round(Number(kg) * 1000);
    start(async () => setResult(await getQuote(country, grams)));
  }

  return (
    <div className="space-y-4">
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-[1fr_10rem_auto] sm:items-end">
        <div>
          <label htmlFor="q-country" className="label">Destination country</label>
          <select id="q-country" className="input" value={country} onChange={(e) => setCountry(e.target.value)} required>
            <option value="">Select a country</option>
            {countries.map((c) => (
              <option key={c.code} value={c.code}>{c.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="q-weight" className="label">Weight (kg)</label>
          <input id="q-weight" className="input" type="number" inputMode="decimal" min="0.01" max="35" step="0.01" placeholder="e.g. 1.5" value={kg} onChange={(e) => setKg(e.target.value)} required />
        </div>
        <button className="btn-primary" disabled={pending}>{pending ? "Pricing…" : "Get price"}</button>
      </form>

      {result && "error" in result && <p className="field-error">{result.error}</p>}
      {result && "options" in result && (
        <div className="space-y-3" aria-live="polite">
          <p className="text-sm text-slate-600">
            {formatWeight(result.weightG)} to {result.country}
          </p>
          {result.options.length === 0 && <p className="text-sm">No service carries this weight to {result.country}. Try a lighter parcel.</p>}
          {result.options.map((o) => (
            <div key={o.code} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 p-4">
              <div>
                <p className="font-semibold">{o.name}</p>
                <p className="text-sm text-slate-600">{o.description}{o.transit && ` · ${o.transit}`}</p>
              </div>
              <div className="flex items-center gap-4">
                <div className="text-right">
                  <p className="text-xl font-bold tabular-nums">{formatINR(o.totalPaise)}</p>
                  <p className="text-xs text-slate-500">incl. {formatINR(o.gstPaise)} GST</p>
                </div>
                <Link href={`/book?country=${country}&weight=${result.weightG}&service=${o.code}`} className="btn-primary">Book</Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
