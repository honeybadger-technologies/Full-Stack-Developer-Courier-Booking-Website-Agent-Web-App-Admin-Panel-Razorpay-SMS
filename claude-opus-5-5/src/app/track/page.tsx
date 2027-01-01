import { redirect } from "next/navigation";

export const metadata = { title: "Track a parcel" };

export default async function TrackPage({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  const { code } = await searchParams;
  const clean = (code ?? "").trim().toUpperCase().replace(/[^0-9A-Z]/g, "");
  if (clean) redirect(`/track/${clean}`);
  return (
    <div className="mx-auto max-w-md card space-y-4">
      <h1>Track a parcel</h1>
      <form className="flex gap-2">
        <input name="code" className="input uppercase" placeholder="Order number" aria-label="Order number" required />
        <button className="btn-primary">Track</button>
      </form>
    </div>
  );
}
