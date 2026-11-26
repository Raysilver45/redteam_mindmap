import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "export",        // génère ./out (files statiques pour Tauri)
  images: { unoptimized: true },
  trailingSlash: true,     // résolution des assets fiable en webview
};

export default nextConfig;
