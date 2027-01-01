"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Notice } from "@/components/ui";
import { formatINR } from "@/lib/domain/format";
import type { ReweighResult } from "@/lib/services/orders";
import { reweighAction } from "../../actions";

/** Phone photos are several MB; shrink to a 1600px JPEG before upload. */
async function shrink(file: File): Promise<Blob> {
  if (!file.type.startsWith("image/")) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return await new Promise((resolve) => canvas.toBlob((b) => resolve(b ?? file), "image/jpeg", 0.8));
  } catch {
    return file;
  }
}

export function WeighForm({ orderId, declaredG, currentG, hasPhoto }: { orderId: string; declaredG: number; currentG: number | null; hasPhoto: boolean }) {
  const router = useRouter();
  const [grams, setGrams] = useState(currentG ? String(currentG) : "");
  const [photo, setPhoto] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [result, setResult] = useState<ReweighResult | null>(null);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  function choose(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0] ?? null;
    setPhoto(f);
    if (preview) URL.revokeObjectURL(preview);
    setPreview(f ? URL.createObjectURL(f) : null);
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    start(async () => {
      const form = new FormData();
      form.set("orderId", orderId);
      form.set("weight_g", grams);
      if (photo) form.set("photo", await shrink(photo), "parcel.jpg");
      const res = await reweighAction(form);
      if (res.ok) {
        setResult(res.result);
        router.refresh();
      } else setError(res.error);
    });
  }

  const diff = Number(grams) - declaredG;

  return (
    <form onSubmit={submit} className="card space-y-4">
      <h2>Weigh and photograph</h2>
      <div>
        <label htmlFor="weight_g" className="label">Actual weight (grams)</label>
        <input id="weight_g" className="input text-2xl" type="number" inputMode="numeric" min={1} max={35000} step={1} value={grams} onChange={(e) => setGrams(e.target.value)} required />
        <p className="mt-1 text-sm text-slate-600">
          Declared {declaredG} g{grams && Number(grams) > 0 && diff !== 0 ? ` · ${diff > 0 ? "+" : ""}${diff} g` : ""}
        </p>
      </div>
      <div>
        <label htmlFor="photo" className="label">Parcel photo{hasPhoto && " (optional, one is on file)"}</label>
        <input id="photo" type="file" accept="image/*" capture="environment" onChange={choose} className="block w-full text-sm" required={!hasPhoto} />
        {/* eslint-disable-next-line @next/next/no-img-element -- local object URL preview */}
        {preview && <img src={preview} alt="Parcel preview" className="mt-2 max-h-48 rounded-lg" />}
      </div>
      {error && <Notice tone="error">{error}</Notice>}
      {result && (
        <Notice tone={result.outcome === "collect" ? "warning" : "success"}>
          {result.outcome === "settled" && "Weight saved. No price change."}
          {result.outcome === "collect" && (
            <>
              New price {formatINR(result.newTotalPaise)}. Customer owes <strong>{formatINR(result.balancePaise)}</strong>. A payment link was sent by SMS
              {result.paymentUrl && (
                <>
                  : <a href={result.paymentUrl} className="link break-all" target="_blank" rel="noopener noreferrer">{result.paymentUrl}</a>
                </>
              )}
            </>
          )}
          {result.outcome === "return" && (
            <>
              New price {formatINR(result.newTotalPaise)}. {formatINR(-result.balancePaise)} {result.returnedAs === "refund" ? "refunded to the customer's payment method" : result.returnedAs === "credit" ? "added to the customer's account credit" : "will be returned to the customer after the office reviews it"}.
            </>
          )}
        </Notice>
      )}
      <button className="btn-primary w-full py-3" disabled={pending}>{pending ? "Saving…" : "Save weight and photo"}</button>
    </form>
  );
}
