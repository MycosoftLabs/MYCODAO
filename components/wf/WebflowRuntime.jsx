"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { WF_RUNTIME_SCRIPTS } from "./assets";
import { WF_SITE_ID, wfPageIdFor } from "./page-ids";

let runtimePromise = null;

function loadScript(src) {
  return new Promise((resolve, reject) => {
    if (document.querySelector(`script[data-wf-runtime="${src}"]`)) {
      resolve();
      return;
    }
    const script = document.createElement("script");
    script.src = src;
    script.async = false;
    script.dataset.wfRuntime = src;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error(`Failed to load Webflow runtime script ${src}`));
    document.body.appendChild(script);
  });
}

/** jQuery and the Webflow chunks must execute strictly in this order. */
function loadRuntime() {
  if (!runtimePromise) {
    runtimePromise = WF_RUNTIME_SCRIPTS.reduce((p, src) => p.then(() => loadScript(src)), Promise.resolve());
  }
  return runtimePromise;
}

function reinitWebflow() {
  const wf = window.Webflow;
  if (!wf) return;
  wf.destroy();
  wf.ready();
  wf.require("ix2")?.init();
  // IX2 page-load triggers (PAGE_START / PAGE_FINISH) only evaluate on this event. The scripts load
  // after the document is complete, so nothing else fires it and hero elements stay hidden.
  setTimeout(() => document.dispatchEvent(new CustomEvent("IX2_PAGE_UPDATE")), 0);
}

/**
 * Boots the self-hosted Webflow runtime (IX2 interactions, navbar, dropdowns, sliders) and
 * re-initialises it after every client-side route change.
 */
export default function WebflowRuntime() {
  const pathname = usePathname();

  useEffect(() => {
    const html = document.documentElement;
    html.setAttribute("data-wf-site", WF_SITE_ID);
    html.setAttribute("data-wf-page", wfPageIdFor(pathname));

    let cancelled = false;
    loadRuntime()
      .then(() => {
        if (cancelled) return;
        reinitWebflow();
      })
      .catch((err) => console.error(err));
    return () => {
      cancelled = true;
    };
  }, [pathname]);

  return null;
}
