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

/** React hydration overwrites <html> className, which drops the classes Webflow's own inline script adds. */
function ensureHtmlModClasses() {
  const html = document.documentElement;
  html.classList.add("w-mod-js");
  if ("ontouchstart" in window || (window.DocumentTouch && document instanceof window.DocumentTouch)) {
    html.classList.add("w-mod-touch");
  }
}

function ix2IsReady(ix2) {
  try {
    const data = ix2?.store?.getState?.().ixData;
    return Boolean(data && data.eventTypeMap && Object.keys(data.eventTypeMap).length > 0);
  } catch {
    return false;
  }
}

function reinitWebflow() {
  const wf = window.Webflow;
  if (!wf) return;
  ensureHtmlModClasses();
  wf.destroy();
  wf.ready();
  const ix2 = wf.require("ix2");
  ix2?.init();
  // IX2 page-load triggers (PAGE_START / PAGE_FINISH) only evaluate on IX2_PAGE_UPDATE, and IX2 drops
  // that event if it arrives before its interaction data is loaded. Wait until it is ready (max ~3s),
  // then fire it once so hero elements are revealed on the first load, not only after a manual kick.
  let tries = 0;
  const fire = () => {
    if (ix2IsReady(ix2) || tries >= 60) {
      document.dispatchEvent(new CustomEvent("IX2_PAGE_UPDATE"));
      return;
    }
    tries += 1;
    setTimeout(fire, 50);
  };
  fire();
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
