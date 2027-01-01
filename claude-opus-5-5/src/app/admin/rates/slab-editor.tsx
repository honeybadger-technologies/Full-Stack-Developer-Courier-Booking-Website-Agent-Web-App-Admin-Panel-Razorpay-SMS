"use client";
import { useActionState, useState } from "react";
import { saveSlabs } from "./actions";

export function SlabEditor({ country, service, slabs }: { country: string; service: string; slabs: { max_weight_g: number; price_paise: number }[] }) {
  const [rows, setRows] = useState(slabs.map((s) => ({ w: String(s.max_weight_g), p: (s.price_paise / 100).toFixed(2) })));
  const [state, action, pending] = useActionState(saveSlabs, {});
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="country" value={country} />
      <input type="hidden" name="service" value={service} />
      <div className="grid grid-cols-[1fr_1fr_auto] gap-2 text-xs font-semibold text-slate-600">
        <span>Up to weight (g)</span><span>Carrier price (₹)</span><span />
      </div>
      <div className="max-h-96 space-y-1 overflow-y-auto">
        {rows.map((r, i) => (
          <div key={i} className="grid grid-cols-[1fr_1fr_auto] gap-2">
            <input name="weight" value={r.w} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, w: e.target.value } : x)))} className="input py-1.5" inputMode="numeric" aria-label={`Weight ${i + 1}`} />
            <input name="price" value={r.p} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, p: e.target.value } : x)))} className="input py-1.5" inputMode="decimal" aria-label={`Price ${i + 1}`} />
            <button type="button" className="btn-secondary px-2 py-1" onClick={() => setRows(rows.filter((_, j) => j !== i))} aria-label={`Remove line ${i + 1}`}>✕</button>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="btn-secondary" onClick={() => setRows([...rows, { w: "", p: "" }])}>Add slab</button>
        <button className="btn-primary" disabled={pending}>{pending ? "Saving…" : "Save slabs"}</button>
        {state.error && <span className="text-sm text-red-600">{state.error}</span>}
        {state.message && <span className="text-sm text-emerald-700">{state.message}</span>}
      </div>
    </form>
  );
}
