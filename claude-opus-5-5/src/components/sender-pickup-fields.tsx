"use client";
import { INDIAN_STATES } from "@/lib/domain/gst";
import { PICKUP_SLOTS } from "@/lib/domain/pickup";

export type SenderState = {
  sender_name: string;
  sender_phone: string;
  sender_email: string;
  sender_address1: string;
  sender_address2: string;
  sender_city: string;
  sender_state: string;
  sender_pincode: string;
};
export type PickupState = { pickup_date: string; pickup_slot: keyof typeof PICKUP_SLOTS };

export function FieldError({ errors, name }: { errors: Record<string, string>; name: string }) {
  return errors[name] ? <p className="field-error">{errors[name]}</p> : null;
}

export function TextField({
  id,
  label,
  value,
  onChange,
  error,
  type = "text",
  required = false,
  autoComplete,
  inputMode,
  className,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  error?: string;
  type?: string;
  required?: boolean;
  autoComplete?: string;
  inputMode?: React.HTMLAttributes<HTMLInputElement>["inputMode"];
  className?: string;
}) {
  return (
    <div className={className}>
      <label htmlFor={id} className="label">
        {label}
        {required && <span className="text-red-600"> *</span>}
      </label>
      <input
        id={id}
        type={type}
        className="input"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        required={required}
        autoComplete={autoComplete}
        inputMode={inputMode}
        aria-invalid={error ? true : undefined}
      />
      {error && <p className="field-error">{error}</p>}
    </div>
  );
}

const dateLabel = (d: string) =>
  new Date(`${d}T00:00:00+05:30`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Kolkata" });

export function SenderPickupFields({
  sender,
  setSender,
  pickup,
  setPickup,
  dates,
  errors,
}: {
  sender: SenderState;
  setSender: (s: SenderState) => void;
  pickup: PickupState;
  setPickup: (p: PickupState) => void;
  dates: string[];
  errors: Record<string, string>;
}) {
  const set = (k: keyof SenderState) => (v: string) => setSender({ ...sender, [k]: v });
  const e = (k: string) => errors[`sender.${k}`];
  return (
    <>
      <fieldset className="card space-y-4">
        <legend className="sr-only">Pickup address</legend>
        <h2>Pickup from</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField id="sender_name" label="Your name" value={sender.sender_name} onChange={set("sender_name")} error={e("sender_name")} required autoComplete="name" />
          <TextField id="sender_phone" label="Mobile" type="tel" value={sender.sender_phone} onChange={set("sender_phone")} error={e("sender_phone")} required autoComplete="tel" />
          <TextField id="sender_email" label="Email" type="email" value={sender.sender_email} onChange={set("sender_email")} error={e("sender_email")} autoComplete="email" className="sm:col-span-2" />
          <TextField id="sender_address1" label="Address" value={sender.sender_address1} onChange={set("sender_address1")} error={e("sender_address1")} required autoComplete="address-line1" className="sm:col-span-2" />
          <TextField id="sender_address2" label="Landmark / area" value={sender.sender_address2} onChange={set("sender_address2")} autoComplete="address-line2" className="sm:col-span-2" />
          <TextField id="sender_city" label="City" value={sender.sender_city} onChange={set("sender_city")} error={e("sender_city")} required autoComplete="address-level2" />
          <div>
            <label htmlFor="sender_state" className="label">State<span className="text-red-600"> *</span></label>
            <select id="sender_state" className="input" value={sender.sender_state} onChange={(ev) => set("sender_state")(ev.target.value)} required>
              <option value="">Select</option>
              {Object.keys(INDIAN_STATES).map((s) => <option key={s}>{s}</option>)}
            </select>
            <FieldError errors={errors} name="sender.sender_state" />
          </div>
          <TextField id="sender_pincode" label="Pincode" value={sender.sender_pincode} onChange={set("sender_pincode")} error={e("sender_pincode")} required inputMode="numeric" autoComplete="postal-code" />
        </div>
      </fieldset>

      <fieldset className="card space-y-4">
        <legend className="sr-only">Pickup time</legend>
        <h2>Pickup time</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="pickup_date" className="label">Date</label>
            <select id="pickup_date" className="input" value={pickup.pickup_date} onChange={(ev) => setPickup({ ...pickup, pickup_date: ev.target.value })}>
              {dates.map((d) => <option key={d} value={d}>{dateLabel(d)}</option>)}
            </select>
            <FieldError errors={errors} name="pickup.pickup_date" />
          </div>
          <div>
            <label htmlFor="pickup_slot" className="label">Time slot</label>
            <select id="pickup_slot" className="input" value={pickup.pickup_slot} onChange={(ev) => setPickup({ ...pickup, pickup_slot: ev.target.value as PickupState["pickup_slot"] })}>
              {Object.entries(PICKUP_SLOTS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
        </div>
      </fieldset>
    </>
  );
}
