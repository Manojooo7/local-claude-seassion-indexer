import type { NextConfig } from "next";

const dev = process.env.NODE_ENV !== "production";

/**
 * The browser may load scripts, styles, fonts, images and data from this app only.
 * Anything from another host (a remote image in a message, an analytics script)
 * is refused by the browser itself. Development adds what hot reload needs.
 * 'unsafe-inline' scripts are needed for Next.js's inline bootstrap; they can
 * only come from this app's own pages, which render log text as plain text.
 */
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  `connect-src 'self'${dev ? " ws://127.0.0.1:* ws://localhost:*" : ""}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const nextConfig: NextConfig = {
  // Native module: load it from node_modules at runtime instead of bundling it.
  serverExternalPackages: ["better-sqlite3"],
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: csp },
          // Following a link out of a message must not reveal the local session URL.
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Content-Type-Options", value: "nosniff" },
        ],
      },
    ];
  },
};

export default nextConfig;
