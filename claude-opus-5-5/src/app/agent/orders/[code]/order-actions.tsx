"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { claimOrder, markHandedOver, markPickedUp } from "../../actions";

const ACTIONS = { claim: claimOrder, pickup: markPickedUp, handover: markHandedOver };

export function OrderActionButton({ action, orderId, label, className = "btn-primary" }: { action: keyof typeof ACTIONS; orderId: string; label: string; className?: string }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  return (
    <div className="space-y-1">
      <button
        className={`${className} w-full py-3`}
        disabled={pending}
        onClick={() =>
          start(async () => {
            const res = await ACTIONS[action](orderId);
            if (res.ok) router.refresh();
            else setError(res.error);
          })
        }
      >
        {pending ? "Saving…" : label}
      </button>
      {error && <p role="alert" className="field-error">{error}</p>}
    </div>
  );
}
