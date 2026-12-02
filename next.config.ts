import type { NextConfig } from "next";
const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  allowedDevOrigins: [
    "192.168.45.164",
    "192.168.*.*",
    "172.20.10.*",
    "172.16.*.*",
    "10.*.*.*",
    "*.local",
  ],
};
export default nextConfig;
