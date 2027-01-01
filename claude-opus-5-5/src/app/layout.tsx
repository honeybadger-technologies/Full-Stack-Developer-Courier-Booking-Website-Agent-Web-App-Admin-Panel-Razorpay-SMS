import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { getProfile, homeFor } from "@/lib/auth";
import { publicEnv } from "@/lib/env";
import "./globals.css";

const brand = publicEnv.brandName();

export const metadata: Metadata = {
  title: { default: `${brand} – International courier from Delhi NCR`, template: `%s | ${brand}` },
  description: "Send parcels abroad from Delhi NCR. Instant prices, doorstep pickup, tracked delivery.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#165a94" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const profile = await getProfile();
  const staff = profile && profile.role !== "customer";
  return (
    <html lang="en">
      <body className="flex min-h-screen flex-col">
        <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
          <nav className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-5 gap-y-2 px-4 py-3">
            <Link href="/" className="text-lg font-bold text-brand-700">
              {brand}
            </Link>
            <div className="ml-auto flex flex-wrap items-center gap-x-4 gap-y-1 text-sm font-medium">
              {!staff && (
                <>
                  <Link href="/#quote" className="hover:text-brand-600">Prices</Link>
                  <Link href="/book" className="hover:text-brand-600">Book</Link>
                  <Link href="/track" className="hover:text-brand-600">Track</Link>
                </>
              )}
              {profile ? (
                <>
                  <Link href={homeFor(profile.role)} className="hover:text-brand-600">
                    {profile.role === "admin" ? "Admin" : profile.role === "agent" ? "Pickups" : "My account"}
                  </Link>
                  <form action="/auth/signout" method="post">
                    <button className="text-slate-500 hover:text-slate-900">Sign out</button>
                  </form>
                </>
              ) : (
                <Link href="/login" className="btn-primary px-3 py-1.5">Sign in</Link>
              )}
            </div>
          </nav>
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:py-10">{children}</main>
        <footer className="border-t border-slate-200 bg-white py-6 text-center text-xs text-slate-500">
          © {new Date().getFullYear()} {brand}. International parcels from Delhi NCR.
        </footer>
      </body>
    </html>
  );
}
