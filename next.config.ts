import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  typedRoutes: true,
  serverExternalPackages: ["heic-convert", "mammoth", "sharp"],
};

export default nextConfig;
