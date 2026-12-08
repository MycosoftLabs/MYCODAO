/** @type {import('next').NextConfig} */
const rawBase = process.env.NEXT_PUBLIC_BASE_PATH?.trim() ?? "";
const basePath =
  rawBase && rawBase !== "/"
    ? rawBase.startsWith("/")
      ? rawBase
      : `/${rawBase}`
    : "";

const nextConfig = {
  /** Avoid 308 /blocks/ → /blocks on mobile browsers (Chrome Android). */
  skipTrailingSlashRedirect: true,
  reactStrictMode: true,
  /** Empty for `https://blocks.mycodao.com/` at root. Set NEXT_PUBLIC_BASE_PATH only if serving under a subpath. */
  basePath,
  output: "standalone",
  /** Lets a verification build run beside the dev server without clobbering .next. */
  distDir: process.env.NEXT_DIST_DIR?.trim() || ".next",
  async redirects() {
    return [
      /** "/" is now the marketing homepage. Blocks hostnames redirect "/" to /blocks/ in middleware.js. */
      { source: "/pulse", destination: "/blocks/", permanent: true },
      { source: "/pulse/", destination: "/blocks/", permanent: true },
      { source: "/pulse/:path*", destination: "/blocks/:path*", permanent: true },
    ];
  },
  async rewrites() {
    return [
      { source: "/blocks", destination: "/blocks/index.html" },
      { source: "/blocks/", destination: "/blocks/index.html" },
    ];
  },
};

export default nextConfig;
