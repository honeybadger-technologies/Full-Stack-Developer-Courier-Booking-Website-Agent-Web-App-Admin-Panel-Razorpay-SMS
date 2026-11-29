import type { Metadata } from "next";
import "./globals.css";

// The brand name is read from the public env at build time; it has no secret in it.
const brand = process.env.BRAND_NAME ?? "Brand Courier";

export const metadata: Metadata = {
  title: `${brand} — International courier, delivered`,
  description:
    "Send parcels across the world. Live pricing, online payment, and a tracking link the moment your parcel ships."
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="site">
          <strong>{brand}</strong>
          <span className="muted">{process.env.NEXT_PUBLIC_TRACK_URL ? "Track" : ""}</span>
        </header>
        <main className="container">{children}</main>
      </body>
    </html>
  );
}
