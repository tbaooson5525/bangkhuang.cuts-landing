import type { NextConfig } from "next";

// Photos never change in place (new photo = new file name), so cache them for a year.
const immutable = [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  async rewrites() {
    return [
      {
        source: "/api/v1/:path*",
        destination: `${process.env.API_BASE_URL}/api/v1/:path*`,
      },
    ];
  },
  async headers() {
    return [
      { source: "/img/:path*", headers: immutable },
      { source: "/uploads/:path*", headers: immutable },
      { source: "/assets/:path*", headers: immutable },
    ];
  },
};

export default nextConfig;
