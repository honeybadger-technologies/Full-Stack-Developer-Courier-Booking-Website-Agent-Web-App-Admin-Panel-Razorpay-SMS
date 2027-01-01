import { requireRole } from "@/lib/auth";
import { ActionForm } from "@/components/action-form";
import { Money, PageHeader } from "@/components/ui";
import { computePrice } from "@/lib/domain/pricing";
import { getCountries, getRates, getServices, getSettings } from "@/lib/services/catalogue";
import { importRates, saveCountry, saveService, saveSettings } from "./actions";
import { SlabEditor } from "./slab-editor";

export const metadata = { title: "Rates & settings" };

export default async function RatesPage({ searchParams }: { searchParams: Promise<{ country?: string; service?: string }> }) {
  await requireRole(["admin"], "/admin/rates");
  const sp = await searchParams;
  const [settings, countries, services] = await Promise.all([getSettings(), getCountries(true), getServices(true)]);
  const country = countries.find((c) => c.code === sp.country) ?? countries[0];
  const service = services.find((s) => s.code === sp.service) ?? services[0];
  const slabs = country && service ? (await getRates(country.code)).filter((r) => r.service_code === service.code) : [];
  const example = computePrice(100000, settings);

  return (
    <div className="space-y-8">
      <PageHeader title="Rates & settings">
        <a href="/api/admin/rates" className="btn-secondary">Export all rates (.xlsx)</a>
      </PageHeader>

      <section className="card space-y-4">
        <h2>Pricing</h2>
        <p className="text-sm text-slate-600">
          Customer price = carrier rate + margin, plus GST on both. Example: a ₹1,000 carrier rate is sold for <Money paise={example.total_paise} className="font-semibold" />.
        </p>
        <ActionForm action={saveSettings} submit="Save settings" className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-4">
            <div><label className="label" htmlFor="margin_flat">Fixed margin per parcel (₹)</label><input id="margin_flat" name="margin_flat" className="input" inputMode="decimal" defaultValue={(settings.margin_flat_paise / 100).toFixed(2)} /></div>
            <div><label className="label" htmlFor="margin_percent">Extra margin (%)</label><input id="margin_percent" name="margin_percent" className="input" inputMode="decimal" defaultValue={settings.margin_percent_bps / 100} /></div>
            <div><label className="label" htmlFor="gst_rate">GST (%)</label><input id="gst_rate" name="gst_rate" className="input" inputMode="decimal" defaultValue={settings.gst_rate_bps / 100} /></div>
            <div>
              <label className="label" htmlFor="overpayment_policy">When parcel weighs less</label>
              <select id="overpayment_policy" name="overpayment_policy" defaultValue={settings.overpayment_policy} className="input">
                <option value="credit">Add account credit</option>
                <option value="refund">Refund via Razorpay</option>
              </select>
            </div>
          </div>
          <h3 className="pt-2 font-semibold">Pickups</h3>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2"><label className="label" htmlFor="pickup_pincode_prefixes">Serviceable pincode prefixes</label><input id="pickup_pincode_prefixes" name="pickup_pincode_prefixes" className="input" defaultValue={settings.pickup_pincode_prefixes.join(", ")} /></div>
            <div><label className="label" htmlFor="pickup_cutoff_hour">Same-day cutoff (hour, IST)</label><input id="pickup_cutoff_hour" name="pickup_cutoff_hour" type="number" min={0} max={23} className="input" defaultValue={settings.pickup_cutoff_hour} /></div>
          </div>
          <h3 className="pt-2 font-semibold">Invoices &amp; tracking</h3>
          <div className="grid gap-4 sm:grid-cols-3">
            <div><label className="label" htmlFor="company_name">Legal name</label><input id="company_name" name="company_name" className="input" defaultValue={settings.company_name} /></div>
            <div><label className="label" htmlFor="company_gstin">GSTIN</label><input id="company_gstin" name="company_gstin" className="input uppercase" defaultValue={settings.company_gstin} /></div>
            <div><label className="label" htmlFor="company_state_code">GST state code</label><input id="company_state_code" name="company_state_code" className="input" defaultValue={settings.company_state_code} /></div>
            <div className="sm:col-span-3"><label className="label" htmlFor="company_address">Registered address</label><input id="company_address" name="company_address" className="input" defaultValue={settings.company_address} /></div>
            <div><label className="label" htmlFor="company_phone">Phone</label><input id="company_phone" name="company_phone" className="input" defaultValue={settings.company_phone} /></div>
            <div><label className="label" htmlFor="company_email">Email</label><input id="company_email" name="company_email" className="input" defaultValue={settings.company_email} /></div>
            <div className="grid grid-cols-2 gap-2">
              <div><label className="label" htmlFor="sac_code">SAC</label><input id="sac_code" name="sac_code" className="input" defaultValue={settings.sac_code} /></div>
              <div><label className="label" htmlFor="invoice_prefix">Invoice prefix</label><input id="invoice_prefix" name="invoice_prefix" className="input uppercase" defaultValue={settings.invoice_prefix} /></div>
            </div>
            <div className="sm:col-span-3">
              <label className="label" htmlFor="tracking_url_template">Carrier tracking URL ({"{tracking}"} is replaced by the number)</label>
              <input id="tracking_url_template" name="tracking_url_template" className="input" defaultValue={settings.tracking_url_template} />
            </div>
          </div>
        </ActionForm>
      </section>

      <section className="card space-y-4">
        <h2>Rate table</h2>
        <form className="flex flex-wrap items-end gap-3">
          <div>
            <label htmlFor="rc" className="label">Country</label>
            <select id="rc" name="country" defaultValue={country?.code} className="input">
              {countries.map((c) => <option key={c.code} value={c.code}>{c.name}{c.is_active ? "" : " (hidden)"}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="rs" className="label">Service</label>
            <select id="rs" name="service" defaultValue={service?.code} className="input">
              {services.map((s) => <option key={s.code} value={s.code}>{s.name}</option>)}
            </select>
          </div>
          <button className="btn-secondary">Show</button>
        </form>
        {country && service && <SlabEditor key={`${country.code}-${service.code}`} country={country.code} service={service.code} slabs={slabs} />}
        <div className="border-t border-slate-200 pt-4">
          <h3 className="mb-2 font-semibold">Import a tariff</h3>
          <p className="mb-2 text-sm text-slate-600">Columns: Country code, Service, Max weight (g), Price (INR). Every country and service pair in the file replaces its existing slabs; pairs not in the file are left alone. Tip: export first, edit, re-import.</p>
          <ActionForm action={importRates} submit="Import" buttonClass="btn-secondary" className="flex flex-wrap items-center gap-3">
            <input type="file" name="file" accept=".xlsx" required className="text-sm" aria-label="Rates file" />
          </ActionForm>
        </div>
      </section>

      <section className="grid gap-6 lg:grid-cols-2">
        <div className="card space-y-3">
          <h2>Services</h2>
          <p className="text-sm text-slate-600">Names and descriptions shown to customers. The carrier service is internal only.</p>
          {services.map((s) => (
            <ActionForm key={s.code} action={saveService} submit="Save" buttonClass="btn-secondary px-3 py-1.5" className="space-y-2 rounded-lg border border-slate-200 p-3">
              <input type="hidden" name="code" value={s.code} />
              <div className="grid grid-cols-2 gap-2">
                <input name="name" defaultValue={s.name} className="input" aria-label="Name" />
                <input name="carrier_service" defaultValue={s.carrier_service} className="input" aria-label="Carrier service" />
                <input name="description" defaultValue={s.description} className="input col-span-2" aria-label="Description" />
                <input name="transit_days" defaultValue={s.transit_days} className="input" aria-label="Transit time" />
                <input name="sort" type="number" defaultValue={s.sort} className="input" aria-label="Sort order" />
              </div>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="is_active" defaultChecked={s.is_active} /> Offered to customers</label>
            </ActionForm>
          ))}
        </div>
        <div className="card space-y-3">
          <h2>Countries</h2>
          <ActionForm action={saveCountry} submit="Add / update" className="flex flex-wrap items-end gap-2">
            <input name="code" maxLength={2} placeholder="ISO" className="input w-20 uppercase" required aria-label="ISO code" />
            <input name="name" placeholder="Country name" className="input w-48" required aria-label="Country name" />
          </ActionForm>
          <ul className="max-h-[28rem] divide-y divide-slate-100 overflow-y-auto text-sm">
            {countries.map((c) => (
              <li key={c.code} className="flex items-center justify-between gap-2 py-1.5">
                <span><span className="font-mono">{c.code}</span> {c.name}</span>
                <ActionForm action={saveCountry} submit={c.is_active ? "Hide" : "Show"} buttonClass="btn-secondary px-2 py-1 text-xs" className="flex">
                  <input type="hidden" name="code" value={c.code} />
                  <input type="hidden" name="name" value={c.name} />
                  <input type="hidden" name="is_active" value={String(!c.is_active)} />
                </ActionForm>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
}
