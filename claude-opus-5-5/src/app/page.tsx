import Link from "next/link";
import { QuoteCalculator } from "@/components/quote-calculator";
import { publicEnv } from "@/lib/env";
import { getCountries } from "@/lib/services/catalogue";

export default async function HomePage() {
  const countries = await getCountries();
  const brand = publicEnv.brandName();
  return (
    <div className="space-y-12">
      <section className="grid gap-8 lg:grid-cols-2 lg:items-center">
        <div className="space-y-4">
          <h1 className="text-3xl sm:text-4xl">Send parcels abroad from your doorstep</h1>
          <p className="text-lg text-slate-600">
            {brand} picks up from anywhere in Delhi NCR and delivers to {countries.length}+ countries. Instant prices, online payment and tracking all the way.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link href="/book" className="btn-primary">Book a pickup</Link>
            <Link href="/book/bulk" className="btn-secondary">Upload many parcels</Link>
          </div>
        </div>
        <div id="quote" className="card scroll-mt-24">
          <h2 className="mb-4">Check the price</h2>
          <QuoteCalculator countries={countries.map(({ code, name }) => ({ code, name }))} />
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-3">
        {[
          ["1. Book and pay", "Enter the parcel details, choose a pickup slot and pay by UPI, card or net banking."],
          ["2. We pick it up", "Our agent weighs and photographs the parcel at your door and labels it for you."],
          ["3. Track to delivery", "Follow every step online. We send SMS and email updates until it is delivered."],
        ].map(([t, d]) => (
          <div key={t} className="card">
            <h2 className="mb-1">{t}</h2>
            <p className="text-sm text-slate-600">{d}</p>
          </div>
        ))}
      </section>

      <section className="card flex flex-wrap items-end gap-3">
        <form action="/track" className="flex w-full flex-wrap items-end gap-3">
          <div className="min-w-48 flex-1">
            <label htmlFor="track-code" className="label">Track a parcel</label>
            <input id="track-code" name="code" className="input uppercase" placeholder="Order number, e.g. 7KQ2M9XA" required />
          </div>
          <button className="btn-secondary">Track</button>
        </form>
      </section>
    </div>
  );
}
