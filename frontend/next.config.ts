import type { NextConfig } from "next";
import path from 'node:path';

const config: NextConfig = {
  poweredByHeader: false,
  turbopack: { root: path.join(__dirname, '..') },
  // Allow a full 10 MiB recording plus its multipart metadata. The API still
  // enforces its own stricter decoded-duration and audio-byte limits.
  experimental: { proxyClientMaxBodySize: '12mb' },
  async rewrites() {
    // This variable is server-only. Deployments expose one HTTPS app URL;
    // clients never need a public localhost or separate backend address.
    const backend = new URL(process.env.BACKEND_URL || 'http://127.0.0.1:8000');
    if (!['http:', 'https:'].includes(backend.protocol) || backend.username || backend.password || backend.search || backend.hash) {
      throw new Error('BACKEND_URL must be an HTTP(S) base URL without credentials, a query or a fragment.');
    }
    return [
      { source: '/healthz', destination: 'http://127.0.0.1:9001/health' },
      { source: '/api/:path*', destination: `${backend.href.replace(/\/$/, '')}/api/:path*` }
    ];
  },
  async headers() {
    return [{ source: "/(.*)", headers: [
      { key: "Referrer-Policy", value: "no-referrer" },
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "X-Frame-Options", value: "DENY" },
      { key: "Permissions-Policy", value: "microphone=(self), camera=(), geolocation=()" }
    ] }];
  }
};
export default config;
