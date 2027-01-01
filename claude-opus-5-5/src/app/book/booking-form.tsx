"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { getQuote, type QuoteView } from "@/app/actions/quote";
import { SenderPickupFields, TextField, type PickupState, type SenderState } from "@/components/sender-pickup-fields";
import { Notice } from "@/components/ui";
import { formatINR, rupeesToPaise } from "@/lib/domain/format";
import { CONTENTS_TYPES, type ContentsType } from "@/lib/domain/order-input";
import { createBookingAction } from "./actions";

type Item = { description: string; quantity: string; value: string; hs_code: string };

export function BookingForm({
  countries,
  dates,
  defaults,
  creditPaise,
}: {
  countries: { code: string; name: string }[];
  dates: string[];
  defaults: { sender: SenderState; country: string; weightG: number | null; service: string };
  creditPaise: number;
}) {
  const router = useRouter();
  const [sender, setSender] = useState<SenderState>(defaults.sender);
  const [pickup, setPickup] = useState<PickupState>({ pickup_date: dates[0] ?? "", pickup_slot: "morning" });
  const [country, setCountry] = useState(defaults.country);
  const [kg, setKg] = useState(defaults.weightG ? String(defaults.weightG / 1000) : "");
  const [service, setService] = useState(defaults.service);
  const [dims, setDims] = useState({ length: "", width: "", height: "" });
  const [receiver, setReceiver] = useState({
    receiver_name: "", receiver_phone: "", receiver_email: "", receiver_address1: "",
    receiver_address2: "", receiver_city: "", receiver_state: "", receiver_postcode: "",
  });
  const [contentsType, setContentsType] = useState<ContentsType>("gift");
  const [items, setItems] = useState<Item[]>([{ description: "", quantity: "1", value: "", hs_code: "" }]);
  const [useCredit, setUseCredit] = useState(true);
  const [quote, setQuote] = useState<QuoteView | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, start] = useTransition();

  const weightG = Math.round(Number(kg) * 1000);

  useEffect(() => {
    if (!country || !(weightG > 0)) return;
    let cancelled = false;
    const t = setTimeout(async () => {
      const q = await getQuote(country, weightG);
      if (cancelled) return;
      setQuote(q);
      if ("options" in q) {
        setService((cur) => (q.options.some((o) => o.code === cur) ? cur : (q.options[0]?.code ?? "")));
      }
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [country, weightG]);

  const options = quote && "options" in quote ? quote.options : [];
  const selected = options.find((o) => o.code === service);
  const credit = useCredit ? Math.min(creditPaise, selected?.totalPaise ?? 0) : 0;

  const setR = (k: keyof typeof receiver) => (v: string) => setReceiver({ ...receiver, [k]: v });
  const setItem = (i: number, k: keyof Item, v: string) => setItems(items.map((it, j) => (j === i ? { ...it, [k]: v } : it)));
  const num = (s: string) => (s.trim() === "" ? null : Number(s));

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const payload = {
      sender,
      pickup,
      use_credit: useCredit,
      parcels: [
        {
          ...receiver,
          service_code: service,
          country_code: country,
          contents_type: contentsType,
          declared_weight_g: weightG,
          length_cm: num(dims.length),
          width_cm: num(dims.width),
          height_cm: num(dims.height),
          items: items.map((it) => ({
            description: it.description,
            quantity: Number(it.quantity),
            value_paise: rupeesToPaise(it.value) ?? Number.NaN,
            hs_code: it.hs_code,
          })),
        },
      ],
    };
    start(async () => {
      const res = await createBookingAction(payload);
      if (res.ok) {
        router.push(res.paymentId ? `/checkout/${res.paymentId}` : `/account/orders/${res.orderIds[0]}?booked=1`);
      } else {
        setErrors(res.errors);
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    });
  }

  const pe = (k: string) => errors[`parcels.0.${k}`];
  const errorCount = Object.keys(errors).length;

  return (
    <form onSubmit={submit} className="space-y-6" noValidate>
      {errorCount > 0 && (
        <Notice tone="error">
          {errors.form ?? `Please fix ${errorCount === 1 ? "the highlighted field" : `the ${errorCount} highlighted fields`}.`}
        </Notice>
      )}

      <fieldset className="card space-y-4">
        <legend className="sr-only">Parcel</legend>
        <h2>Parcel</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="country" className="label">Destination country<span className="text-red-600"> *</span></label>
            <select id="country" className="input" value={country} onChange={(e) => setCountry(e.target.value)} required>
              <option value="">Select a country</option>
              {countries.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
            </select>
            {pe("country_code") && <p className="field-error">{pe("country_code")}</p>}
          </div>
          <div>
            <label htmlFor="weight" className="label">Weight (kg)<span className="text-red-600"> *</span></label>
            <input id="weight" className="input" type="number" inputMode="decimal" step="0.01" min="0.01" max="35" value={kg} onChange={(e) => setKg(e.target.value)} required />
            <p className="mt-1 text-xs text-slate-500">Our agent weighs the parcel at pickup. Any difference is settled then.</p>
            {pe("declared_weight_g") && <p className="field-error">{pe("declared_weight_g")}</p>}
          </div>
        </div>
        <details className="text-sm">
          <summary className="cursor-pointer text-slate-600">Dimensions (optional)</summary>
          <div className="mt-3 grid grid-cols-3 gap-3">
            {(["length", "width", "height"] as const).map((d) => (
              <TextField key={d} id={d} label={`${d[0].toUpperCase()}${d.slice(1)} (cm)`} inputMode="numeric" value={dims[d]} onChange={(v) => setDims({ ...dims, [d]: v })} error={pe(`${d}_cm`)} />
            ))}
          </div>
        </details>

        {quote && "error" in quote && <p className="field-error">{quote.error}</p>}
        {options.length > 0 && (
          <div role="radiogroup" aria-label="Service" className="grid gap-2">
            {options.map((o) => (
              <label key={o.code} className={`flex cursor-pointer items-center justify-between gap-3 rounded-lg border p-3 ${service === o.code ? "border-brand-500 bg-brand-50" : "border-slate-200"}`}>
                <span className="flex items-center gap-3">
                  <input type="radio" name="service" value={o.code} checked={service === o.code} onChange={() => setService(o.code)} />
                  <span>
                    <span className="block font-semibold">{o.name}</span>
                    <span className="block text-xs text-slate-600">{o.transit}</span>
                  </span>
                </span>
                <span className="font-bold tabular-nums">{formatINR(o.totalPaise)}</span>
              </label>
            ))}
          </div>
        )}
        {quote && "options" in quote && options.length === 0 && <p className="text-sm text-amber-700">No service carries this weight to the chosen country.</p>}
        {pe("service_code") && <p className="field-error">{pe("service_code")}</p>}
      </fieldset>

      <fieldset className="card space-y-4">
        <legend className="sr-only">Receiver</legend>
        <h2>Deliver to</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField id="receiver_name" label="Receiver name" value={receiver.receiver_name} onChange={setR("receiver_name")} error={pe("receiver_name")} required className="sm:col-span-2" />
          <TextField id="receiver_address1" label="Address line 1" value={receiver.receiver_address1} onChange={setR("receiver_address1")} error={pe("receiver_address1")} required className="sm:col-span-2" />
          <TextField id="receiver_address2" label="Address line 2" value={receiver.receiver_address2} onChange={setR("receiver_address2")} className="sm:col-span-2" />
          <TextField id="receiver_city" label="City" value={receiver.receiver_city} onChange={setR("receiver_city")} error={pe("receiver_city")} required />
          <TextField id="receiver_state" label="State / region" value={receiver.receiver_state} onChange={setR("receiver_state")} />
          <TextField id="receiver_postcode" label="Postcode / ZIP" value={receiver.receiver_postcode} onChange={setR("receiver_postcode")} />
          <TextField id="receiver_phone" label="Receiver phone" type="tel" value={receiver.receiver_phone} onChange={setR("receiver_phone")} />
          <TextField id="receiver_email" label="Receiver email" type="email" value={receiver.receiver_email} onChange={setR("receiver_email")} error={pe("receiver_email")} className="sm:col-span-2" />
        </div>
      </fieldset>

      <fieldset className="card space-y-4">
        <legend className="sr-only">Contents</legend>
        <h2>Contents (for customs)</h2>
        <div>
          <label htmlFor="contents_type" className="label">Type</label>
          <select id="contents_type" className="input" value={contentsType} onChange={(e) => setContentsType(e.target.value as ContentsType)}>
            {Object.entries(CONTENTS_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </div>
        {items.map((it, i) => (
          <div key={i} className="grid grid-cols-2 gap-3 rounded-lg border border-slate-200 p-3 sm:grid-cols-[1fr_5rem_8rem_8rem_auto] sm:items-end">
            <TextField id={`item-desc-${i}`} label="Description" value={it.description} onChange={(v) => setItem(i, "description", v)} error={pe(`items.${i}.description`)} required className="col-span-2 sm:col-span-1" />
            <TextField id={`item-qty-${i}`} label="Qty" inputMode="numeric" value={it.quantity} onChange={(v) => setItem(i, "quantity", v)} error={pe(`items.${i}.quantity`)} />
            <TextField id={`item-val-${i}`} label="Value each (₹)" inputMode="decimal" value={it.value} onChange={(v) => setItem(i, "value", v)} error={pe(`items.${i}.value_paise`) && "Enter an amount"} required />
            <TextField id={`item-hs-${i}`} label="HS code" inputMode="numeric" value={it.hs_code} onChange={(v) => setItem(i, "hs_code", v)} error={pe(`items.${i}.hs_code`)} />
            {items.length > 1 && (
              <button type="button" className="btn-secondary col-span-2 sm:col-span-1" onClick={() => setItems(items.filter((_, j) => j !== i))}>Remove</button>
            )}
          </div>
        ))}
        {pe("items") && <p className="field-error">{pe("items")}</p>}
        {items.length < 10 && (
          <button type="button" className="btn-secondary" onClick={() => setItems([...items, { description: "", quantity: "1", value: "", hs_code: "" }])}>
            Add item
          </button>
        )}
      </fieldset>

      <SenderPickupFields sender={sender} setSender={setSender} pickup={pickup} setPickup={setPickup} dates={dates} errors={errors} />

      <div className="card sticky bottom-0 z-10 space-y-3">
        {creditPaise > 0 && (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={useCredit} onChange={(e) => setUseCredit(e.target.checked)} />
            Use account credit ({formatINR(creditPaise)} available)
          </label>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm text-slate-600">To pay now</p>
            <p className="text-2xl font-bold tabular-nums">{selected ? formatINR(selected.totalPaise - credit) : "—"}</p>
          </div>
          <button className="btn-primary px-6" disabled={pending || !selected}>
            {pending ? "Saving…" : "Continue to payment"}
          </button>
        </div>
      </div>
    </form>
  );
}
