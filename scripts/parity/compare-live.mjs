#!/usr/bin/env node
/**
 * Live-vs-local parity test for the mycodao.com Webflow mirror.
 *
 * Usage:
 *   node scripts/parity/compare-live.mjs [--out <dir>] [--local http://localhost:3004] [--live https://mycodao.com]
 *       [--pages /,/about] [--no-screens] [--no-assets]
 *
 * Writes report.json and report.html (side-by-side screenshots + diffs) to --out.
 * Exit code 1 when any unexpected difference is found.
 */
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import puppeteer from "puppeteer";
import { PNG } from "pngjs";

const args = process.argv.slice(2);
const arg = (name, def) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : def;
};
const flag = (name) => args.includes(`--${name}`);

const LIVE = arg("live", "https://mycodao.com").replace(/\/$/, "");
const LOCAL = arg("local", "http://localhost:3004").replace(/\/$/, "");
const OUT = path.resolve(arg("out", path.join(process.cwd(), ".parity-report")));
const ONLY_PAGES = arg("pages", "")?.split(",").filter(Boolean);
const SCREENS = !flag("no-screens");
const ASSETS = !flag("no-assets");
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/146.0 Safari/537.36";
const VIEWPORTS = [
  { name: "desktop", width: 1440, height: 900, isMobile: false },
  { name: "mobile", width: 390, height: 844, isMobile: true },
];
const PIXEL_THRESHOLD = 48; // per-channel delta that counts as a changed pixel
const LIVE_HOSTS = /^https?:\/\/(?:www\.)?mycodao\.com/i;

/**
 * Deliberate local changes approved by Morgan (Dec 7, 2026). Matching differences are reported as
 * "expected" instead of failures.
 */
const EXPECTED = {
  links: [
    { live: /^https?:\/\/app\.bio\.xyz/i, local: /^\/token#get-myco$/ },
    { text: /join mycodao/i, live: /^#$/, local: /^https:\/\/discord\.gg\// },
    { text: /submit project/i, live: /^#$/, local: /^\/proposal$/ },
  ],
  // The internal Get MYCO portal on /token replaces the bio.xyz hand-off.
  localOnlyTextPages: { "/token": true },
  localOnlyLinkPages: { "/token": /jup\.ag|raydium\.io|dexscreener\.com|solscan\.io|realms\.today/ },
  meta: {
    // Same image, self-hosted instead of hotlinked from imgur.
    ogImage: (live, local) => /i\.imgur\.com\/(\w+)\./.test(live) && local.includes(live.match(/i\.imgur\.com\/(\w+)\./)[1]),
    // Webflow emits no canonical tag; the mirror adds one per page.
    canonical: (live, local) => !live && /^https:\/\/mycodao\.com(\/|$)/.test(local),
  },
  // Analytics beacon from the embedded DexScreener chart on the /token portal.
  localFailedRequests: /pls\.dexscreener\.com\/api\/event/,
};

fs.mkdirSync(path.join(OUT, "shots"), { recursive: true });

function normHref(href) {
  if (!href) return "";
  let h = href.trim();
  if (LIVE_HOSTS.test(h) || h.startsWith(LOCAL)) {
    const u = new URL(h);
    h = `${u.pathname}${u.search}${u.hash}`;
  }
  if (h.length > 1 && h.endsWith("/") && h.startsWith("/")) h = h.slice(0, -1);
  return h;
}

function assetKey(src) {
  if (!src || src.startsWith("data:")) return null;
  let base;
  try {
    base = path.posix.basename(new URL(src, LOCAL).pathname);
  } catch {
    return null;
  }
  try {
    base = decodeURIComponent(base);
  } catch {}
  return base
    .replace(/__[0-9a-f]{8}(?=\.[a-z0-9]+$)/i, "")
    .replace(/[^A-Za-z0-9._-]+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/-[0-9a-f]{6}(?=\.[a-z0-9]+$)/i, "")
    .toLowerCase();
}

function multisetDiff(a, b) {
  const count = new Map();
  for (const x of a) count.set(x, (count.get(x) || 0) + 1);
  const onlyB = [];
  for (const x of b) {
    const n = count.get(x) || 0;
    if (n > 0) count.set(x, n - 1);
    else onlyB.push(x);
  }
  const onlyA = [];
  for (const [x, n] of count) for (let i = 0; i < n; i++) onlyA.push(x);
  return { onlyA, onlyB };
}

function slug(p) {
  return p === "/" ? "home" : p.replace(/^\//, "").replace(/[^a-z0-9]+/gi, "_");
}

async function crawl(browserPage, origin, maxPages = 80) {
  const seen = new Set(["/"]);
  const queue = ["/"];
  while (queue.length && seen.size <= maxPages) {
    const p = queue.shift();
    try {
      await browserPage.goto(origin + p, { waitUntil: "domcontentloaded", timeout: 45000 });
      const hrefs = await browserPage.$$eval("a[href]", (as) => as.map((a) => a.href));
      for (const raw of hrefs) {
        let u;
        try {
          u = new URL(raw);
        } catch {
          continue;
        }
        const sameHost = origin.includes("localhost") ? u.origin === origin : LIVE_HOSTS.test(u.origin);
        if (!sameHost) continue;
        let pathname = u.pathname.replace(/\/$/, "") || "/";
        if (/\.(png|jpe?g|svg|webp|pdf|gif|mp4|ico|xml|txt)$/i.test(pathname)) continue;
        if (!seen.has(pathname)) {
          seen.add(pathname);
          queue.push(pathname);
        }
      }
    } catch (e) {
      console.warn(`crawl ${origin}${p}: ${e.message}`);
    }
  }
  return [...seen].sort();
}

async function settle(page) {
  await page.evaluate(async () => {
    document.querySelectorAll('img[loading="lazy"]').forEach((i) => (i.loading = "eager"));
    await new Promise((resolve) => {
      let y = 0;
      const step = () => {
        window.scrollTo(0, y);
        y += Math.max(300, window.innerHeight * 0.6);
        if (y < document.documentElement.scrollHeight + window.innerHeight) setTimeout(step, 120);
        else resolve();
      };
      step();
    });
    await document.fonts?.ready;
    const imgs = [...document.images].filter((i) => !i.complete);
    await Promise.race([
      Promise.all(imgs.map((i) => new Promise((r) => i.addEventListener("load", r, { once: true }) || i.addEventListener("error", r, { once: true })))),
      new Promise((r) => setTimeout(r, 8000)),
    ]);
    window.scrollTo(0, 0);
  });
  await new Promise((r) => setTimeout(r, 2500));
}

/**
 * Webflow IX2 scroll-into-view animations start hidden, and the hero is sized in vh, so neither a
 * fullPage capture nor a page-tall viewport shows the real page. Scroll one viewport at a time, let each
 * band's animations finish, and stitch the bands. Fixed elements are hidden after the first band so the
 * navbar is not repeated down the image.
 */
async function stitchedShot(page, opts) {
  await page.bringToFront();
  const vh = opts.height;
  const total = await page.evaluate(() => document.documentElement.scrollHeight);
  const out = new PNG({ width: opts.width, height: total });
  for (let y = 0; y < total; y += vh) {
    const top = Math.min(y, Math.max(0, total - vh));
    await page.evaluate((t) => window.scrollTo(0, t), top);
    if (y === vh) {
      await page.evaluate(() => {
        for (const el of document.querySelectorAll("body *")) {
          if (getComputedStyle(el).position === "fixed") el.setAttribute("data-parity-hidden", el.style.visibility || "-");
        }
        document.querySelectorAll("[data-parity-hidden]").forEach((el) => (el.style.visibility = "hidden"));
      });
    }
    await new Promise((r) => setTimeout(r, y === 0 ? 1500 : 1000));
    const tile = PNG.sync.read(await page.screenshot({ type: "png" }));
    const offset = y - top;
    const rows = Math.min(tile.height - offset, total - y);
    PNG.bitblt(tile, out, 0, offset, Math.min(tile.width, opts.width), rows, 0, y);
  }
  await page.evaluate(() => {
    document.querySelectorAll("[data-parity-hidden]").forEach((el) => {
      const prev = el.getAttribute("data-parity-hidden");
      el.style.visibility = prev === "-" ? "" : prev;
      el.removeAttribute("data-parity-hidden");
    });
    window.scrollTo(0, 0);
  });
  return PNG.sync.write(out);
}

async function extract(page) {
  return page.evaluate(() => {
    const norm = (s) => (s || "").replace(/\s+/g, " ").trim();
    const isVisible = (el) => {
      if (!el.getClientRects().length) return false;
      const cs = getComputedStyle(el);
      return cs.visibility !== "hidden" && cs.display !== "none";
    };
    const meta = (sel) => document.querySelector(sel)?.getAttribute("content") || "";
    return {
      meta: {
        title: document.title,
        description: meta('meta[name="description"]'),
        ogTitle: meta('meta[property="og:title"]'),
        ogDescription: meta('meta[property="og:description"]'),
        ogImage: meta('meta[property="og:image"]'),
        twitterTitle: meta('meta[property="twitter:title"],meta[name="twitter:title"]'),
        canonical: document.querySelector('link[rel="canonical"]')?.getAttribute("href") || "",
        robots: meta('meta[name="robots"]'),
        lang: document.documentElement.lang,
      },
      text: document.body.innerText.split("\n").map(norm).filter(Boolean),
      headings: [...document.querySelectorAll("h1,h2,h3,h4,h5,h6")].map((h) => `${h.tagName}: ${norm(h.textContent)}`),
      links: [...document.querySelectorAll("a[href]")].map((a) => ({
        text: norm(a.innerText || a.getAttribute("aria-label") || a.querySelector("img")?.alt || ""),
        href: a.getAttribute("href"),
        abs: a.href,
        visible: isVisible(a),
      })),
      images: [...document.images].map((i) => ({
        src: i.getAttribute("src") || "",
        abs: i.src,
        alt: i.alt,
        loaded: i.complete && i.naturalWidth > 0,
        visible: isVisible(i),
      })),
      forms: [...document.forms].map((f) => ({
        name: f.getAttribute("data-name") || f.getAttribute("name") || f.id || "",
        fields: [...f.elements].map((e) => `${e.tagName.toLowerCase()}:${e.type || ""}:${e.name || ""}`).filter((s) => !s.endsWith(":")),
      })),
      height: document.documentElement.scrollHeight,
      hasHorizontalScroll: document.documentElement.scrollWidth > window.innerWidth + 1,
    };
  });
}

function pixelDiff(bufA, bufB, outFile) {
  const a = PNG.sync.read(bufA);
  const b = PNG.sync.read(bufB);
  const w = Math.min(a.width, b.width);
  const h = Math.min(a.height, b.height);
  const diff = new PNG({ width: w, height: h });
  let changed = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const ia = (a.width * y + x) << 2;
      const ib = (b.width * y + x) << 2;
      const io = (w * y + x) << 2;
      const d = Math.max(
        Math.abs(a.data[ia] - b.data[ib]),
        Math.abs(a.data[ia + 1] - b.data[ib + 1]),
        Math.abs(a.data[ia + 2] - b.data[ib + 2]),
      );
      if (d > PIXEL_THRESHOLD) {
        changed++;
        diff.data[io] = 255;
        diff.data[io + 1] = 0;
        diff.data[io + 2] = 60;
        diff.data[io + 3] = 255;
      } else {
        const g = (a.data[ia] + a.data[ia + 1] + a.data[ia + 2]) / 3;
        diff.data[io] = diff.data[io + 1] = diff.data[io + 2] = Math.round(g * 0.35 + 160);
        diff.data[io + 3] = 255;
      }
    }
  }
  fs.writeFileSync(outFile, PNG.sync.write(diff));
  return { changedPct: +(100 * (changed / (w * h))).toFixed(3), liveHeight: a.height, localHeight: b.height };
}

function isExpectedLink(liveL, localL) {
  return EXPECTED.links.some(
    (r) => (!r.text || r.text.test(liveL.text)) && r.live.test(liveL.href) && r.local.test(localL.href),
  );
}

/**
 * Links are aligned with a longest-common-subsequence so one inserted block (the /token portal) does not
 * shift every later link. Unmatched links inside the same gap are then paired in order.
 */
function compareLinks(liveLinks, localLinks, pagePath) {
  const live = liveLinks.map((l) => ({ ...l, href: normHref(l.href) }));
  const local = localLinks.map((l) => ({ ...l, href: normHref(l.href) }));
  const key = (l) => `${l.text}|${l.href}`;
  const n = live.length;
  const m = local.length;
  const dp = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--)
      dp[i][j] = key(live[i]) === key(local[j]) ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);

  const unexpected = [];
  const expected = [];
  const localAllowed = EXPECTED.localOnlyLinkPages[pagePath];
  let gapLive = [];
  let gapLocal = [];
  const flush = () => {
    const k = Math.max(gapLive.length, gapLocal.length);
    for (let x = 0; x < k; x++) {
      const [ia, a] = gapLive[x] || [];
      const [ib, b] = gapLocal[x] || [];
      const entry = { index: ib ?? ia, live: a ? `${a.text} -> ${a.href}` : "(none)", local: b ? `${b.text} -> ${b.href}` : "(none)" };
      if (a && b && a.text === b.text && isExpectedLink(a, b)) expected.push(entry);
      else if (!a && b && localAllowed?.test(b.href)) expected.push({ ...entry, note: "local addition" });
      else unexpected.push(entry);
    }
    gapLive = [];
    gapLocal = [];
  };
  let i = 0;
  let j = 0;
  while (i < n || j < m) {
    if (i < n && j < m && key(live[i]) === key(local[j])) {
      flush();
      i++;
      j++;
    } else if (j >= m || (i < n && dp[i + 1][j] >= dp[i][j + 1])) gapLive.push([i, live[i++]]);
    else gapLocal.push([j, local[j++]]);
  }
  flush();

  // Adjacent duplicate links can push the halves of one expected pair into different gaps.
  const liveOnly = unexpected.filter((e) => e.local === "(none)");
  const localOnly = unexpected.filter((e) => e.live === "(none)");
  const split = (s) => {
    const at = s.lastIndexOf(" -> ");
    return { text: s.slice(0, at), href: s.slice(at + 4) };
  };
  for (const a of liveOnly) {
    const la = split(a.live);
    const b = localOnly.find((e) => !e.paired && split(e.local).text === la.text && isExpectedLink(la, split(e.local)));
    if (!b) continue;
    b.paired = a.paired = true;
    expected.push({ index: b.index, live: a.live, local: b.local });
  }
  return { unexpected: unexpected.filter((e) => !e.paired), expected, liveCount: n, localCount: m };
}

async function sha1Of(url) {
  const res = await fetch(url, { headers: { "user-agent": UA } });
  if (!res.ok) return { status: res.status };
  const buf = Buffer.from(await res.arrayBuffer());
  return { status: res.status, sha1: createHash("sha1").update(buf).digest("hex"), bytes: buf.length };
}

async function pool(items, size, fn) {
  const out = [];
  let i = 0;
  await Promise.all(
    Array.from({ length: size }, async () => {
      while (i < items.length) {
        const idx = i++;
        out[idx] = await fn(items[idx]);
      }
    }),
  );
  return out;
}

function chromePath() {
  const candidates = [
    process.env.PUPPETEER_EXECUTABLE_PATH,
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "/usr/bin/google-chrome",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  ].filter(Boolean);
  return candidates.find((p) => fs.existsSync(p));
}

async function main() {
  const browser = await puppeteer.launch({
    headless: true,
    protocolTimeout: 120000,
    executablePath: chromePath(),
    args: ["--hide-scrollbars", "--force-color-profile=srgb"],
  });
  const livePage = await browser.newPage();
  const localPage = await browser.newPage();
  for (const p of [livePage, localPage]) await p.setUserAgent(UA);

  const consoleErrors = { live: [], local: [] };
  const failedRequests = { live: [], local: [] };
  const wire = (page, key) => {
    page.on("console", (m) => m.type() === "error" && consoleErrors[key].push({ url: page.url(), text: m.text().slice(0, 300) }));
    page.on("pageerror", (e) => consoleErrors[key].push({ url: page.url(), text: `pageerror: ${String(e.message).slice(0, 300)}` }));
    page.on("requestfailed", (r) => failedRequests[key].push({ url: page.url(), request: r.url(), error: r.failure()?.errorText }));
    page.on("response", (r) => r.status() >= 400 && failedRequests[key].push({ url: page.url(), request: r.url(), error: `HTTP ${r.status()}` }));
  };
  wire(livePage, "live");
  wire(localPage, "local");

  console.log("Crawling live and local...");
  const [livePages, localPages] = await Promise.all([crawl(livePage, LIVE), crawl(localPage, LOCAL)]);
  const pageSet = multisetDiff(livePages, localPages);
  const pages = ONLY_PAGES.length ? ONLY_PAGES : livePages;
  console.log(`live pages: ${livePages.length}, local pages: ${localPages.length}`);

  const results = [];
  const assetPairs = new Map();

  for (const p of pages) {
    const r = { path: p, viewports: {} };
    for (const vp of VIEWPORTS) {
      const vpRes = {};
      const opts = { width: vp.width, height: vp.height, isMobile: vp.isMobile, hasTouch: vp.isMobile, deviceScaleFactor: 1 };
      await Promise.all([livePage.setViewport(opts), localPage.setViewport(opts)]);
      const [liveResp, localResp] = await Promise.all([
        livePage.goto(LIVE + p, { waitUntil: "networkidle2", timeout: 60000 }).catch((e) => ({ status: () => `ERR ${e.message}` })),
        localPage.goto(LOCAL + p, { waitUntil: "networkidle2", timeout: 90000 }).catch((e) => ({ status: () => `ERR ${e.message}` })),
      ]);
      vpRes.status = { live: liveResp?.status?.(), local: localResp?.status?.() };
      await Promise.all([settle(livePage), settle(localPage)]);
      const [L, M] = await Promise.all([extract(livePage), extract(localPage)]);

      if (vp.name === "desktop") {
        r.meta = Object.fromEntries(
          Object.keys(L.meta).map((k) => [k, { same: L.meta[k] === M.meta[k], live: L.meta[k], local: M.meta[k] }]),
        );
        const t = multisetDiff(L.text, M.text);
        r.text = { liveOnly: t.onlyA, localOnly: t.onlyB, liveLines: L.text.length, localLines: M.text.length };
        const h = multisetDiff(L.headings, M.headings);
        r.headings = { liveOnly: h.onlyA, localOnly: h.onlyB, live: L.headings.length, local: M.headings.length };
        r.links = compareLinks(L.links, M.links, r.path);
        r.forms = { same: JSON.stringify(L.forms) === JSON.stringify(M.forms), live: L.forms, local: M.forms };

        const liveImgs = L.images.map((i) => assetKey(i.src)).filter(Boolean);
        const localImgs = M.images.map((i) => assetKey(i.src)).filter(Boolean);
        const im = multisetDiff(liveImgs, localImgs);
        r.images = {
          liveOnly: im.onlyA,
          localOnly: im.onlyB,
          live: liveImgs.length,
          local: localImgs.length,
          brokenLocal: M.images.filter((i) => i.visible && !i.loaded).map((i) => i.src),
          brokenLive: L.images.filter((i) => i.visible && !i.loaded).map((i) => i.src),
        };
        const localByKey = new Map(M.images.map((i) => [assetKey(i.src), i.abs]));
        for (const i of L.images) {
          const k = assetKey(i.src);
          if (k && localByKey.has(k) && !assetPairs.has(k)) assetPairs.set(k, { key: k, live: i.abs, local: localByKey.get(k), page: p });
        }
      }
      vpRes.height = { live: L.height, local: M.height };
      vpRes.horizontalScroll = { live: L.hasHorizontalScroll, local: M.hasHorizontalScroll };

      if (SCREENS) {
        const base = `${slug(p)}_${vp.name}`;
        const a = await stitchedShot(livePage, opts);
        const b = await stitchedShot(localPage, opts);
        fs.writeFileSync(path.join(OUT, "shots", `${base}_live.png`), a);
        fs.writeFileSync(path.join(OUT, "shots", `${base}_local.png`), b);
        vpRes.pixels = pixelDiff(a, b, path.join(OUT, "shots", `${base}_diff.png`));
        vpRes.shots = { live: `shots/${base}_live.png`, local: `shots/${base}_local.png`, diff: `shots/${base}_diff.png` };
      }
      r.viewports[vp.name] = vpRes;
      console.log(
        `${p} [${vp.name}] status ${vpRes.status.live}/${vpRes.status.local} height ${L.height}/${M.height}` +
          (vpRes.pixels ? ` pixels ${vpRes.pixels.changedPct}%` : ""),
      );
    }
    results.push(r);
  }

  let assets = [];
  if (ASSETS) {
    console.log(`Hashing ${assetPairs.size} image pairs...`);
    assets = await pool([...assetPairs.values()], 8, async (pair) => {
      const [a, b] = await Promise.all([sha1Of(pair.live), sha1Of(pair.local)]);
      return { ...pair, liveStatus: a.status, localStatus: b.status, identical: !!a.sha1 && a.sha1 === b.sha1, liveBytes: a.bytes, localBytes: b.bytes };
    });
  }

  await browser.close();

  // "Failed to fetch RSC payload" is logged when the test's own navigation aborts a Next link prefetch;
  // a prefetch that fails for a real reason still shows up in failedRequests.
  const localErrorsReal = consoleErrors.local.filter(
    (e) => !/favicon|Download the React DevTools|Failed to fetch RSC payload .*TypeError: Failed to fetch/i.test(e.text),
  );
  const failedLocal = failedRequests.local.filter(
    (f) => !/_next\/webpack-hmr|net::ERR_ABORTED/.test(`${f.request} ${f.error}`) && !EXPECTED.localFailedRequests.test(f.request),
  );

  const issues = [];
  if (pageSet.onlyA.length) issues.push(`Pages on live missing locally: ${pageSet.onlyA.join(", ")}`);
  for (const r of results) {
    for (const [vpName, v] of Object.entries(r.viewports)) {
      if (![200, 304].includes(v.status.local)) issues.push(`${r.path} [${vpName}] local status ${v.status.local}`);
      if (v.horizontalScroll.local && !v.horizontalScroll.live) issues.push(`${r.path} [${vpName}] horizontal scroll only on local`);
    }
    for (const [k, m] of Object.entries(r.meta)) if (!m.same && !EXPECTED.meta[k]?.(m.live, m.local)) issues.push(`${r.path} meta ${k}: live "${m.live}" vs local "${m.local}"`);
    const textExpected = EXPECTED.localOnlyTextPages[r.path];
    if (r.text.liveOnly.length) issues.push(`${r.path} text missing locally: ${r.text.liveOnly.length} line(s)`);
    if (r.text.localOnly.length && !textExpected) issues.push(`${r.path} extra text locally: ${r.text.localOnly.length} line(s)`);
    if (r.links.unexpected.length) issues.push(`${r.path} link differences: ${r.links.unexpected.length}`);
    if (!r.forms.same) issues.push(`${r.path} form fields differ`);
    if (r.images.liveOnly.length) issues.push(`${r.path} images missing locally: ${r.images.liveOnly.join(", ")}`);
    if (r.images.brokenLocal.length) issues.push(`${r.path} broken local images: ${r.images.brokenLocal.length}`);
  }
  for (const a of assets) if (!a.identical) issues.push(`asset ${a.key} not byte-identical (live ${a.liveStatus}/${a.liveBytes}B, local ${a.localStatus}/${a.localBytes}B)`);
  if (localErrorsReal.length) issues.push(`local console errors: ${localErrorsReal.length}`);
  if (failedLocal.length) issues.push(`local failed requests: ${failedLocal.length}`);

  const report = {
    generatedAt: new Date().toISOString(),
    live: LIVE,
    local: LOCAL,
    pages: { live: livePages, local: localPages, missingLocally: pageSet.onlyA, localOnly: pageSet.onlyB },
    results,
    assets: { total: assets.length, identical: assets.filter((a) => a.identical).length, mismatched: assets.filter((a) => !a.identical) },
    consoleErrors: { live: consoleErrors.live, local: localErrorsReal },
    failedRequests: { live: failedRequests.live, local: failedLocal },
    issues,
  };
  fs.writeFileSync(path.join(OUT, "report.json"), JSON.stringify(report, null, 2));
  fs.writeFileSync(path.join(OUT, "report.html"), renderHtml(report));
  console.log(`\n${issues.length ? `${issues.length} issue(s):\n - ${issues.join("\n - ")}` : "No unexpected differences."}`);
  console.log(`Report: ${path.join(OUT, "report.html")}`);
  process.exit(issues.length ? 1 : 0);
}

function esc(s) {
  return String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
}

function renderHtml(report) {
  const rows = report.results
    .map((r) => {
      const vps = Object.entries(r.viewports)
        .map(
          ([name, v]) => `
        <h4>${name} — height live ${v.height.live}px / local ${v.height.local}px${v.pixels ? ` — ${v.pixels.changedPct}% pixels differ` : ""}</h4>
        ${
          v.shots
            ? `<div class="shots"><figure><figcaption>Live (Webflow)</figcaption><a href="${v.shots.live}"><img loading="lazy" src="${v.shots.live}"></a></figure>
               <figure><figcaption>Local (Next.js)</figcaption><a href="${v.shots.local}"><img loading="lazy" src="${v.shots.local}"></a></figure>
               <figure><figcaption>Difference (red)</figcaption><a href="${v.shots.diff}"><img loading="lazy" src="${v.shots.diff}"></a></figure></div>`
            : ""
        }`,
        )
        .join("");
      const list = (title, items) => (items.length ? `<details><summary>${esc(title)} (${items.length})</summary><ul>${items.map((x) => `<li>${esc(typeof x === "string" ? x : `${x.live}  ⟶  ${x.local}`)}</li>`).join("")}</ul></details>` : "");
      const metaBad = Object.entries(r.meta).filter(([, m]) => !m.same).map(([k, m]) => `${k}: "${m.live}" vs "${m.local}"`);
      return `<section><h2>${esc(r.path)}</h2>
        <p>Text lines ${r.text.liveLines}/${r.text.localLines} · links ${r.links.liveCount}/${r.links.localCount} · images ${r.images.live}/${r.images.local} · headings ${r.headings.live}/${r.headings.local} · forms ${r.forms.same ? "same" : "DIFFERENT"}</p>
        ${list("Metadata differences", metaBad)}
        ${list("Text on live, missing locally", r.text.liveOnly)}
        ${list("Text only on local", r.text.localOnly)}
        ${list("Unexpected link differences", r.links.unexpected)}
        ${list("Approved link changes", r.links.expected)}
        ${list("Images on live, missing locally", r.images.liveOnly)}
        ${list("Broken local images", r.images.brokenLocal)}
        ${vps}</section>`;
    })
    .join("");
  return `<!doctype html><meta charset="utf-8"><title>mycodao.com parity — ${esc(report.generatedAt)}</title>
<style>body{font:14px system-ui;margin:24px;background:#111;color:#eee}a{color:#8cf}section{border-top:1px solid #444;padding:12px 0}
.shots{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;align-items:start}.shots img{width:100%;border:1px solid #333;background:#fff}
figure{margin:0}figcaption{font-weight:600;margin-bottom:4px}summary{cursor:pointer}.ok{color:#6d6}.bad{color:#f77}</style>
<h1>mycodao.com: live vs local parity</h1>
<p>Generated ${esc(report.generatedAt)} · live ${esc(report.live)} · local ${esc(report.local)}</p>
<p>Pages: live ${report.pages.live.length}, local ${report.pages.local.length}${report.pages.missingLocally.length ? ` · <b class="bad">missing locally: ${esc(report.pages.missingLocally.join(", "))}</b>` : ""}${report.pages.localOnly.length ? ` · local-only: ${esc(report.pages.localOnly.join(", "))}` : ""}</p>
<p>Images byte-identical: ${report.assets.identical}/${report.assets.total}</p>
<h3 class="${report.issues.length ? "bad" : "ok"}">${report.issues.length ? `${report.issues.length} issue(s)` : "No unexpected differences"}</h3>
<ul>${report.issues.map((i) => `<li>${esc(i)}</li>`).join("")}</ul>${rows}`;
}

main().catch((e) => {
  console.error(e);
  process.exit(2);
});
