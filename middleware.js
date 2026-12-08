/** @type {import('next/server').NextRequest} */

import { NextResponse } from "next/server";

/**
 * Host-aware routing.
 *
 *   mycodao.com, www.mycodao.com        marketing site at /. www and http 301 to https://mycodao.com
 *   blocks / blocks-v2 / aws-blocks     "/" goes to the Blocks dashboard at /blocks/
 *   pulse.mycodao.com                   legacy host, 301 to blocks.mycodao.com
 *   localhost, ALB DNS names, other     served as-is (so local dev and health checks work)
 */
const CANONICAL_HOST = (process.env.CANONICAL_HOST || "mycodao.com").toLowerCase();
const BLOCKS_HOST = "blocks.mycodao.com";
const LEGACY_PULSE_HOST = "pulse.mycodao.com";
const BLOCKS_HOSTS = new Set([BLOCKS_HOST, "blocks-v2.mycodao.com", "aws-blocks.mycodao.com"]);

export function middleware(request) {
  const host = (request.headers.get("host")?.split(":")[0] ?? "").toLowerCase();
  const forwardedProto = request.headers.get("x-forwarded-proto");

  // Legacy pulse host → blocks host (preserve path + query).
  if (host === LEGACY_PULSE_HOST) {
    const dest = new URL(request.url);
    dest.hostname = BLOCKS_HOST;
    dest.port = "";
    dest.protocol = "https:";
    return NextResponse.redirect(dest, 301);
  }

  // Canonical marketing host: www → apex, and http → https (only when the proxy says it was http).
  const isMarketingHost = host === CANONICAL_HOST || host === `www.${CANONICAL_HOST}`;
  if (isMarketingHost && process.env.NODE_ENV === "production") {
    const needsHost = host !== CANONICAL_HOST;
    const needsHttps = forwardedProto === "http";
    if (needsHost || needsHttps) {
      const dest = new URL(request.url);
      dest.hostname = CANONICAL_HOST;
      dest.port = "";
      dest.protocol = "https:";
      return NextResponse.redirect(dest, 301);
    }
  }

  // Blocks hostnames: /token is the compact Blocks token view; the apex /token is the marketing page.
  if (BLOCKS_HOSTS.has(host) && request.nextUrl.pathname === "/token") {
    return NextResponse.rewrite(new URL("/blocks-token", request.url));
  }

  // Blocks hostnames: send / to the dashboard.
  if (BLOCKS_HOSTS.has(host) && request.nextUrl.pathname === "/") {
    const dest = new URL("/blocks/", request.url);
    dest.search = request.nextUrl.search;
    return NextResponse.redirect(dest);
  }

  // In dev, app is served at / (no basePath). Redirect /mycodao.financial -> / so old links work.
  if (process.env.NODE_ENV !== "production" && request.nextUrl.pathname.startsWith("/mycodao.financial")) {
    const path = request.nextUrl.pathname.slice("/mycodao.financial".length) || "/";
    const url = new URL(path, request.url);
    url.search = request.nextUrl.search;
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/",
    "/((?!_next/static|_next/image|favicon.ico).*)",
    "/mycodao.financial",
    "/mycodao.financial/:path*",
  ],
};
