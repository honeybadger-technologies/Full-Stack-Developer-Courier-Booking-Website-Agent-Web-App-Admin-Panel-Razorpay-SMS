"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { codeFromScan } from "@/lib/domain/scan";
import { searchOrders, type SearchHit } from "../actions";

export function Scanner() {
  const router = useRouter();
  const video = useRef<HTMLVideoElement>(null);
  const [active, setActive] = useState(false);
  const [message, setMessage] = useState("");
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<SearchHit[] | null>(null);
  const [pending, start] = useTransition();

  useEffect(() => {
    if (!active || !video.current) return;
    let stop: (() => void) | undefined;
    let done = false;
    (async () => {
      try {
        const { BrowserQRCodeReader } = await import("@zxing/browser");
        const reader = new BrowserQRCodeReader();
        const controls = await reader.decodeFromConstraints(
          { video: { facingMode: "environment" } },
          video.current!,
          (result) => {
            if (!result || done) return;
            const code = codeFromScan(result.getText());
            if (code) {
              done = true;
              controls.stop();
              navigator.vibrate?.(100);
              router.push(`/agent/orders/${code}`);
            } else {
              setMessage("That QR code is not one of our stickers.");
            }
          },
        );
        stop = () => controls.stop();
        if (done) controls.stop();
      } catch {
        setMessage("Camera unavailable. Allow camera access, or search below.");
        setActive(false);
      }
    })();
    return () => {
      done = true;
      stop?.();
    };
  }, [active, router]);

  function search(e: React.FormEvent) {
    e.preventDefault();
    start(async () => setHits(await searchOrders(query)));
  }

  return (
    <div className="space-y-6">
      <div className="card space-y-3">
        <h1>Scan sticker</h1>
        <div className="relative aspect-square overflow-hidden rounded-lg bg-slate-900">
          <video ref={video} className="h-full w-full object-cover" muted playsInline />
          {!active && (
            <button className="btn-primary absolute inset-0 m-auto h-14 w-48" onClick={() => { setMessage(""); setActive(true); }}>
              Start camera
            </button>
          )}
          {active && <div className="pointer-events-none absolute inset-[15%] rounded-xl border-4 border-white/70" />}
        </div>
        {message && <p className="text-sm text-amber-700">{message}</p>}
        {active && <button className="btn-secondary w-full" onClick={() => setActive(false)}>Stop camera</button>}
      </div>

      <div className="card space-y-3">
        <h2>Can&apos;t scan? Search</h2>
        <form onSubmit={search} className="flex gap-2">
          <input className="input" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Order no., phone or name" aria-label="Search orders" minLength={3} required />
          <button className="btn-primary" disabled={pending}>{pending ? "…" : "Search"}</button>
        </form>
        {hits && hits.length === 0 && <p className="text-sm text-slate-600">No matching pickups.</p>}
        {hits && hits.length > 0 && (
          <ul className="divide-y divide-slate-100">
            {hits.map((h) => (
              <li key={h.code}>
                <Link href={`/agent/orders/${h.code}`} className="flex justify-between gap-3 py-3">
                  <span>
                    <span className="font-semibold">{h.sender_name}</span>
                    <span className="block text-sm text-slate-600">{h.sender_phone} · {h.sender_city}</span>
                  </span>
                  <span className="font-mono text-sm">{h.code}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
