import { publicTracking } from "@/lib/app/data";
import { notFound } from "next/navigation";
import { loadConfig } from "@/lib/config/env";

export const dynamic = "force-dynamic";

// The branded tracker. Public: the customer (or anyone with the link) sees the status in the
// brand's voice. It is the URL the QR and every "shipped" notification point to. It never shows an
// India Post or agency name — only the brand.
export default async function TrackPage({ params }: { params: { ref: string } }) {
  const track = await publicTracking(params.ref);
  if (!track) notFound();
  const brand = loadConfig().brandName;

  return (
    <div className="grid">
      <h1>
        {brand} · {track.ref}
      </h1>
      <div className="card">
        <p>
          Status: <strong>{track.status}</strong>
        </p>
        <p className="muted">Last updated {new Date(track.updated).toLocaleString()}</p>
      </div>
      {track.status === "Delivered" && <p style={{ color: "green" }}>Delivered. Thank you for shipping with us.</p>}
    </div>
  );
}
