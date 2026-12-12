import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Static export (ADDENDUM v2 §5c): the app is fully client-side, has no API
  // routes and uses no next/image, so `next build` emits a deployable `out/`.
  // See docs/DEPLOY.md for the manual build + offline checklist.
  output: "export",
  trailingSlash: true,
  images: { unoptimized: true },
  devIndicators: false,
  reactStrictMode: true,
};

export default nextConfig;
