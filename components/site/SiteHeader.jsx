"use client";

import Link from "next/link";
import { useState } from "react";
import { EXTERNAL_LINKS, NAV_LINKS } from "@/lib/site-nav";

const TOUCH = "inline-flex min-h-[44px] items-center whitespace-nowrap";

export default function SiteHeader() {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-myco-medium-grey bg-myco-light/95 backdrop-blur pt-[env(safe-area-inset-top)]">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-2 md:px-6">
        <Link href="/" className={`${TOUCH} gap-2`} aria-label="MycoDAO home" onClick={() => setIsOpen(false)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/assets/mycodao/brand/logo.svg" alt="MycoDAO" width={130} height={38} className="h-9 w-auto" />
        </Link>

        <nav className="hidden items-center gap-1 md:flex" aria-label="Main">
          {NAV_LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className={`${TOUCH} rounded-md px-3 text-sm font-medium text-myco-ink hover:text-myco-red`}
            >
              {link.label}
            </Link>
          ))}
          <Link
            href="/proposal"
            className={`${TOUCH} rounded-md px-3 text-sm font-medium text-myco-ink hover:text-myco-red`}
          >
            Submit a Proposal
          </Link>
          <a
            href={EXTERNAL_LINKS.blocks}
            className={`${TOUCH} ml-2 rounded-full bg-myco-ink px-5 text-sm font-medium text-myco-light hover:bg-myco-red`}
          >
            Try BLOCKS
          </a>
        </nav>

        <button
          type="button"
          className={`${TOUCH} min-w-[44px] justify-center rounded-md border border-myco-medium-grey px-3 text-sm md:hidden`}
          aria-expanded={isOpen}
          aria-controls="mobile-nav"
          onClick={() => setIsOpen((prev) => !prev)}
        >
          {isOpen ? "Close" : "Menu"}
        </button>
      </div>

      {isOpen ? (
        <nav id="mobile-nav" className="border-t border-myco-medium-grey bg-myco-light px-4 pb-6 pt-2 md:hidden" aria-label="Mobile">
          <ul className="flex flex-col">
            {[...NAV_LINKS, { href: "/proposal", label: "Submit a Proposal" }].map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  className={`${TOUCH} w-full border-b border-myco-light-grey py-2 text-base font-medium`}
                  onClick={() => setIsOpen(false)}
                >
                  {link.label}
                </Link>
              </li>
            ))}
            <li className="pt-4">
              <a
                href={EXTERNAL_LINKS.blocks}
                className={`${TOUCH} w-full justify-center rounded-full bg-myco-ink px-5 text-base font-medium text-myco-light`}
              >
                Try BLOCKS
              </a>
            </li>
          </ul>
        </nav>
      ) : null}
    </header>
  );
}
