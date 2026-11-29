// Next.js config. The customer photos + generated PDFs are streamed, so the server action body
// limit is kept generous. The QR scanner reads the camera in the browser; its page is a server
// component, so SSR stays on and the scanner itself is a "use client" component.
/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  experimental: { serverActions: { bodySize: "12mb" } },
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "**.supabase.co" },
      { protocol: "https", hostname: "**.supabase.in" }
    ]
  }
};

export default nextConfig;
