"use client";
import { useActionState } from "react";
import { formatINR } from "@/lib/domain/format";
import { runReconciliation } from "./actions";

export function ReconcileForm({ defaultFrom, defaultTo }: { defaultFrom: string; defaultTo: string }) {
  const [state, action, pending] = useActionState(runReconciliation, {});
  return (
    <div className="space-y-3">
      <form action={action} className="flex flex-wrap items-end gap-3">
        <div>
          <label htmlFor="from" className="label">From</label>
          <input id="from" name="from" type="date" defaultValue={defaultFrom} className="input" />
        </div>
        <div>
          <label htmlFor="to" className="label">To</label>
          <input id="to" name="to" type="date" defaultValue={defaultTo} className="input" />
        </div>
        <button className="btn-primary" disabled={pending}>{pending ? "Checking Razorpay…" : "Reconcile with Razorpay"}</button>
      </form>
      {state.error && <p className="field-error">{state.error}</p>}
      {state.report && (
        <div className="space-y-2 text-sm">
          <p>
            Razorpay payments in period: <strong>{state.report.razorpayCount}</strong> · matched: <strong>{state.report.matched}</strong> · issues:{" "}
            <strong className={state.report.issues.length ? "text-red-700" : "text-emerald-700"}>{state.report.issues.length}</strong>
            {state.recovered && ` · pending payments confirmed from Razorpay: ${state.recovered.recovered} of ${state.recovered.checked}`}
          </p>
          <ul className="list-inside list-disc">
            {state.report.issues.map((i, n) => (
              <li key={n}>
                {i.kind === "missing_in_db" && <>Captured in Razorpay but not recorded here: <span className="font-mono">{i.razorpayPaymentId}</span> ({formatINR(i.amountPaise)}). Refund it or attach it to an order.</>}
                {i.kind === "not_captured" && <>Marked paid here but Razorpay says “{i.razorpayStatus}”: <span className="font-mono">{i.razorpayPaymentId}</span></>}
                {i.kind === "amount_mismatch" && <>Amount differs for <span className="font-mono">{i.razorpayPaymentId}</span>: ours {formatINR(i.oursPaise)}, Razorpay {formatINR(i.theirsPaise)}</>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
