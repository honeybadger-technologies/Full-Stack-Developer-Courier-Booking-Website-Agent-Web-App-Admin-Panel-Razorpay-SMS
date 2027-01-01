"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { SenderPickupFields, type PickupState, type SenderState } from "@/components/sender-pickup-fields";
import { Notice } from "@/components/ui";
import { formatINR, formatWeight } from "@/lib/domain/format";
import { createBookingAction, previewBulkAction, type BulkPreview } from "../actions";

export function BulkUpload({ dates, defaults, creditPaise }: { dates: string[]; defaults: SenderState; creditPaise: number }) {
  const router = useRouter();
  const [sender, setSender] = useState(defaults);
  const [pickup, setPickup] = useState<PickupState>({ pickup_date: dates[0] ?? "", pickup_slot: "morning" });
  const [preview, setPreview] = useState<BulkPreview | null>(null);
  const [error, setError] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [useCredit, setUseCredit] = useState(true);
  const [pending, start] = useTransition();

  const valid = preview?.rows.filter((r) => r.totalPaise !== null) ?? [];
  const invalidCount = (preview?.errors.length ?? 0) + (preview?.rows.length ?? 0) - valid.length;

  function upload(form: FormData) {
    setError("");
    start(async () => {
      const res = await previewBulkAction(form);
      if ("error" in res) {
        setError(res.error);
        setPreview(null);
      } else setPreview(res);
    });
  }

  function book() {
    start(async () => {
      const res = await createBookingAction({ sender, pickup, use_credit: useCredit, parcels: valid.map((r) => r.parcel) });
      if (res.ok) router.push(res.paymentId ? `/checkout/${res.paymentId}` : "/account?booked=1");
      else {
        setErrors(res.errors);
        setError(res.errors.form ?? "Some details need fixing. Check the highlighted fields.");
      }
    });
  }

  return (
    <div className="space-y-6">
      <div className="card space-y-4">
        <h2>1. Upload your parcels</h2>
        <p className="text-sm text-slate-600">
          Fill in one row per parcel using our <a href="/api/bulk-template" className="link">Excel template</a>, then upload it here. Up to 500 parcels per file.
        </p>
        <form action={upload} className="flex flex-wrap items-center gap-3">
          <input name="file" type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" required className="text-sm" aria-label="Excel file" />
          <button className="btn-secondary" disabled={pending}>{pending ? "Reading…" : "Check file"}</button>
        </form>
        {error && <Notice tone="error">{error}</Notice>}
      </div>

      {preview && (
        <div className="card space-y-4">
          <h2>2. Review</h2>
          {invalidCount > 0 && (
            <Notice tone="warning">
              {invalidCount} row{invalidCount === 1 ? "" : "s"} cannot be booked and will be skipped. Fix {invalidCount === 1 ? "it" : "them"} in the sheet and upload again, or continue with the rest.
            </Notice>
          )}
          {preview.errors.length > 0 && (
            <ul className="list-inside list-disc text-sm text-red-700">
              {preview.errors.map((e) => <li key={`${e.row}-${e.message}`}>{e.row > 0 ? `Row ${e.row}: ` : ""}{e.message}</li>)}
            </ul>
          )}
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr><th>Row</th><th>Receiver</th><th>Country</th><th>Service</th><th>Weight</th><th className="text-right">Price</th></tr>
              </thead>
              <tbody>
                {preview.rows.map((r) => (
                  <tr key={r.row} className={r.totalPaise === null ? "bg-red-50" : ""}>
                    <td>{r.row}</td>
                    <td>{r.parcel.receiver_name}<br /><span className="text-xs text-slate-500">{r.parcel.receiver_city}</span></td>
                    <td>{r.parcel.country_code}</td>
                    <td>{r.parcel.service_code}</td>
                    <td>{formatWeight(r.parcel.declared_weight_g)}</td>
                    <td className="text-right tabular-nums">{r.totalPaise === null ? <span className="text-red-700">{r.problem}</span> : formatINR(r.totalPaise)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {valid.length > 0 && (
        <>
          <SenderPickupFields sender={sender} setSender={setSender} pickup={pickup} setPickup={setPickup} dates={dates} errors={errors} />
          <div className="card flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm text-slate-600">{valid.length} parcel{valid.length === 1 ? "" : "s"}</p>
              <p className="text-2xl font-bold tabular-nums">{formatINR(preview!.totalPaise)}</p>
              {creditPaise > 0 && (
                <label className="mt-1 flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={useCredit} onChange={(e) => setUseCredit(e.target.checked)} />
                  Use account credit ({formatINR(creditPaise)})
                </label>
              )}
            </div>
            <button className="btn-primary px-6" onClick={book} disabled={pending}>{pending ? "Booking…" : "Book and pay"}</button>
          </div>
        </>
      )}
    </div>
  );
}
