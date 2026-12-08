"use client";

import { useEffect, useState } from "react";
import {
  MYCO_CANONICAL_SOLANA_MINT,
  mycoExternalLinks,
} from "@/lib/adapters/myco-price-sources";

const REALMS_DAO = "https://app.realms.today/dao/At93fiCMzEkZWBAHxSNjfk7zUHnF3JcxyCyPjZELjK9Y";

const usd = (n, digits = 2) =>
  typeof n === "number" && Number.isFinite(n) && n > 0
    ? n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: digits })
    : null;

function Stat({ label, value }) {
  return (
    <div style={{ minWidth: 140 }}>
      <div style={{ fontSize: 13, opacity: 0.7 }}>{label}</div>
      <div style={{ fontSize: 22, fontWeight: 600 }}>{value ?? "Unavailable"}</div>
    </div>
  );
}

/**
 * Internal "Get MYCO" portal (replaces the old app.bio.xyz hop). Live market data comes from
 * /api/myco (DexScreener, GeckoTerminal fallback). If it cannot be reached we say so; no
 * placeholder numbers are ever shown.
 */
export default function GetMycoPortal() {
  const [snapshot, setSnapshot] = useState(null);
  const [status, setStatus] = useState("loading");
  const [copied, setCopied] = useState(false);
  const links = mycoExternalLinks(MYCO_CANONICAL_SOLANA_MINT);

  useEffect(() => {
    let alive = true;
    fetch("/api/myco", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((data) => {
        if (!alive) return;
        setSnapshot(data);
        setStatus(data?.price > 0 ? "live" : "unavailable");
      })
      .catch(() => alive && setStatus("unavailable"));
    return () => {
      alive = false;
    };
  }, []);

  async function copyMint() {
    try {
      await navigator.clipboard.writeText(MYCO_CANONICAL_SOLANA_MINT);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  const change = typeof snapshot?.changePct === "number" ? snapshot.changePct : null;
  const buttons = [
    { href: links.jupiter, label: "Swap on Jupiter", className: "button is-myco w-button" },
    { href: links.raydium, label: "Swap on Raydium", className: "button is-secondary w-button" },
    { href: links.dexscreener, label: "Chart on DexScreener", className: "button is-secondary w-button" },
    { href: links.solscan, label: "View on Solscan", className: "button is-secondary w-button" },
    { href: REALMS_DAO, label: "Vote with MYCO", className: "button is-secondary w-button" },
  ].filter((b) => b.href);

  return (
    <section id="get-myco" className="content-block_section" style={{ scrollMarginTop: 96 }}>
      <div className="margin-global">
        <div className="container-large">
          <div className="content-component_grey" style={{ padding: "2rem" }}>
            <h2 className="heading-style-h2">Get MYCO</h2>
            <p className="text-size-medium" style={{ maxWidth: 640 }}>
              MYCO is a Solana token. Swap SOL for MYCO with a wallet such as Phantom or Solflare,
              then use it to vote on proposals and fund research in the DAO.
            </p>

            <div style={{ display: "flex", flexWrap: "wrap", gap: "1.5rem", margin: "1.5rem 0" }} aria-live="polite">
              <Stat label="Price" value={status === "loading" ? "Loading…" : usd(snapshot?.price, 6)} />
              <Stat
                label="24h change"
                value={status === "loading" ? "Loading…" : change === null || status !== "live" ? null : `${change >= 0 ? "+" : ""}${change.toFixed(2)}%`}
              />
              <Stat label="Liquidity" value={status === "loading" ? "Loading…" : usd(snapshot?.liquidityUsd, 0)} />
              <Stat label="FDV" value={status === "loading" ? "Loading…" : usd(snapshot?.fdv, 0)} />
            </div>
            {status === "unavailable" && (
              <p style={{ fontSize: 14, opacity: 0.75 }}>
                Live market data is unavailable right now. You can still swap using the links below.
              </p>
            )}

            <div style={{ margin: "1rem 0 1.5rem" }}>
              <div style={{ fontSize: 13, opacity: 0.7 }}>Token mint address (Solana)</div>
              <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12 }}>
                <code style={{ wordBreak: "break-all", fontSize: 15 }}>{MYCO_CANONICAL_SOLANA_MINT}</code>
                <button type="button" onClick={copyMint} className="button is-secondary w-button" style={{ minHeight: 44 }}>
                  {copied ? "Copied" : "Copy"}
                </button>
              </div>
              <p style={{ fontSize: 13, opacity: 0.7, marginTop: 8 }}>
                Always confirm the mint address matches before swapping.
              </p>
            </div>

            <div className="button-group" style={{ flexWrap: "wrap" }}>
              {buttons.map((b) => (
                <a key={b.label} href={b.href} target="_blank" rel="noopener noreferrer" className={b.className}>
                  {b.label}
                </a>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
