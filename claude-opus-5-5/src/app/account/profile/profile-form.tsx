"use client";
import { useActionState } from "react";
import { INDIAN_STATES } from "@/lib/domain/gst";
import type { Profile } from "@/lib/db/types";
import { updateProfile } from "../actions";

export function ProfileForm({ profile }: { profile: Profile }) {
  const [state, action, pending] = useActionState(updateProfile, {});
  const field = (name: keyof Profile, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div>
      <label htmlFor={name} className="label">{label}</label>
      <input id={name} name={name} defaultValue={String(profile[name] ?? "")} className="input" {...props} />
    </div>
  );
  return (
    <form action={action} className="card space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        {field("full_name", "Full name", { required: true, autoComplete: "name" })}
        {field("phone", "Mobile", { required: true, type: "tel", autoComplete: "tel" })}
        <div className="sm:col-span-2">{field("address1", "Default pickup address", { autoComplete: "address-line1" })}</div>
        <div className="sm:col-span-2">{field("address2", "Landmark / area", { autoComplete: "address-line2" })}</div>
        {field("city", "City", { autoComplete: "address-level2" })}
        <div>
          <label htmlFor="state" className="label">State</label>
          <select id="state" name="state" defaultValue={profile.state} className="input">
            <option value="">Select</option>
            {Object.keys(INDIAN_STATES).map((s) => <option key={s}>{s}</option>)}
          </select>
        </div>
        {field("pincode", "Pincode", { inputMode: "numeric", autoComplete: "postal-code" })}
      </div>
      {state.error && <p className="field-error">{state.error}</p>}
      {state.message && <p className="text-sm text-emerald-700">{state.message}</p>}
      <button className="btn-primary" disabled={pending}>{pending ? "Saving…" : "Save"}</button>
    </form>
  );
}
