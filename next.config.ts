import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Standalone output → Docker / Railway / Render / any Node host
  output: "standalone",
  // Dev: allow LAN / Tailscale / 127.0.0.1 HMR
  allowedDevOrigins: ["127.0.0.1", "localhost", "100.119.198.67"],
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "image.pollinations.ai",
      },
      {
        protocol: "https",
        hostname: "**.digitaloceanspaces.com",
      },
      {
        protocol: "https",
        hostname: "**.pixio.myapps.ai",
      },
    ],
  },
};

export default nextConfig;
