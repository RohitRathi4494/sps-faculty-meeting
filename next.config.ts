import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Load nodemailer from node_modules at runtime instead of bundling it.
  serverExternalPackages: ["nodemailer"],
  experimental: {
    serverActions: { bodySizeLimit: "10mb" }, // signed-copy scans
  },
};

export default nextConfig;
