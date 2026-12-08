"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const MARKETING_PREFIXES = ["/science", "/about", "/projects", "/dao", "/fungip", "/proposal", "/token", "/privacy-policy", "/terms-of-service", "/store"];

function isMarketingPath(pathname) {
  return pathname === "/" || MARKETING_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

/**
 * Internal link for the persistent navbar/footer. Adds Webflow's `w--current` state from the
 * router, since this chrome is not re-rendered by the server on client navigation.
 * Routes outside the (marketing) group (e.g. /token, /blocks) use a full page load so the
 * Webflow stylesheet does not leak into them.
 */
export default function WfNavLink({ href, className, children, ...rest }) {
  const pathname = usePathname() || "/";
  const target = href.split(/[?#]/)[0] || "/";
  // A link with a #fragment (e.g. /token#get-myco) is an in-page action, not the "current page" tab.
  const isCurrent = target === pathname && !href.includes("#");
  const classes = [className, isCurrent ? "w--current" : null].filter(Boolean).join(" ") || undefined;
  const props = { ...rest, href, className: classes, "aria-current": isCurrent ? "page" : undefined };

  if (!isMarketingPath(target)) return <a {...props}>{children}</a>;
  return <Link {...props}>{children}</Link>;
}
