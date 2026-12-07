import Link from "next/link";
import { EXTERNAL_LINKS, LEGAL_LINKS, NAV_LINKS } from "@/lib/site-nav";

const LINK = "inline-flex min-h-[44px] items-center text-sm hover:text-myco-red";

export default function SiteFooter() {
  return (
    <footer className="border-t border-myco-medium-grey bg-myco-light-grey pb-[env(safe-area-inset-bottom)]">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 md:grid-cols-3 md:px-6">
        <div>
          <p className="font-display text-2xl font-bold">MycoDAO</p>
          <p className="mt-2 max-w-xs text-sm text-myco-dark-grey">The Mycology BioDAO. Money. Nature. Science.</p>
        </div>

        <nav aria-label="Site">
          <p className="text-xs font-medium uppercase tracking-wide text-myco-dark-grey">Explore</p>
          <ul className="mt-2 flex flex-col">
            {NAV_LINKS.map((link) => (
              <li key={link.href}>
                <Link href={link.href} className={LINK}>
                  {link.label}
                </Link>
              </li>
            ))}
            <li>
              <Link href="/proposal" className={LINK}>
                Submit a Proposal
              </Link>
            </li>
          </ul>
        </nav>

        <nav aria-label="Community">
          <p className="text-xs font-medium uppercase tracking-wide text-myco-dark-grey">Community</p>
          <ul className="mt-2 flex flex-col">
            {[
              ["Governance (Realms)", EXTERNAL_LINKS.realms],
              ["Bio.xyz launchpad", EXTERNAL_LINKS.bioxyz],
              ["BLOCKS", EXTERNAL_LINKS.blocks],
              ["X", EXTERNAL_LINKS.x],
              ["YouTube", EXTERNAL_LINKS.youtube],
              ["Discord", EXTERNAL_LINKS.discord],
            ].map(([label, href]) => (
              <li key={href}>
                <a href={href} className={LINK} rel="noopener noreferrer" target="_blank">
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </div>

      <div className="border-t border-myco-medium-grey">
        <div className="mx-auto flex max-w-7xl flex-col gap-1 px-4 py-4 text-sm text-myco-dark-grey md:flex-row md:items-center md:justify-between md:px-6">
          <p>© {new Date().getFullYear()} MycoDAO</p>
          <ul className="flex gap-4">
            {LEGAL_LINKS.map((link) => (
              <li key={link.href}>
                <Link href={link.href} className={LINK}>
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </footer>
  );
}
