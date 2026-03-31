/** @type {import('next').NextConfig} */
const nextConfig = {
  transpilePackages: ["@pixel-forge/shared"],

  images: {
    remotePatterns: [
      // S3 / OSS storage
      { protocol: "https", hostname: "**.amazonaws.com" },
      { protocol: "https", hostname: "**.aliyuncs.com" },
      // Cloudflare R2
      { protocol: "https", hostname: "**.r2.dev" },
      // Local dev storage
      { protocol: "http", hostname: "localhost" },
    ],
  },

  async rewrites() {
    const apiUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001";
    return [
      {
        source: "/api/:path*",
        destination: `${apiUrl}/api/:path*`,
      },
      {
        source: "/ws/:path*",
        destination: `${apiUrl}/ws/:path*`,
      },
      // Proxy storage access in dev
      {
        source: "/storage/:path*",
        destination: `${apiUrl}/storage/:path*`,
      },
    ];
  },

  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
