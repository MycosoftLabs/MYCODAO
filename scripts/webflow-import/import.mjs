#!/usr/bin/env node
/**
 * Webflow -> Next.js importer for mycodao.com.
 *
 * Reads a static scrape of the live Webflow site and regenerates:
 *   public/assets/mycodao/wf/{img,css,js,fonts}   self-hosted assets (no Webflow CDN hotlinks)
 *   components/wf/WfNavbar.jsx, WfFooter.jsx       shared chrome
 *   components/wf/pages/*.jsx                       page bodies as JSX
 *   components/wf/page-ids.js                       pathname -> data-wf-page map
 *   app/(marketing)/<route>/page.js                 thin route files with metadata
 *
 * Usage:
 *   node scripts/webflow-import/import.mjs [--scrape <dir>] [--offline]
 *
 * Assets missing from the scrape are fetched from the live origin unless --offline is set.
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "node-html-parser";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const args = process.argv.slice(2);
const argValue = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};
const SCRAPE = path.resolve(argValue("--scrape", "C:/Users/Owner1/mycodao-scrape-20261206"));
const SITE = path.join(SCRAPE, "site");
const OFFLINE = args.includes("--offline");

const WF_SITE_ID = "67cf17c9273c4a2f0d9df536";
const PUBLIC_BASE = "/assets/mycodao/wf";
const OUT_ASSETS = path.join(REPO, "public", "assets", "mycodao", "wf");
const OUT_COMPONENTS = path.join(REPO, "components", "wf");
const OUT_PAGES = path.join(OUT_COMPONENTS, "pages");
const OUT_ROUTES = path.join(REPO, "app", "(marketing)");
const OG_IMAGE_URL = "https://i.imgur.com/HiS9GOX.png";
const OG_IMAGE_NAME = "mycodao-og-HiS9GOX.png";

const PROJECT_SLUGS = [
  "lab-in-a-box",
  "mushroomgo",
  "myco-app-mycodex",
  "myco-scholarships",
  "project-fusarium",
  "project-lion",
  "project-oyster",
];

const pascal = (s) =>
  s
    .split(/[^a-zA-Z0-9]+/)
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join("");

const PAGES = [
  { route: "/", dir: "", component: "Home" },
  { route: "/science", dir: "science", component: "Science" },
  { route: "/about", dir: "about", component: "About" },
  { route: "/projects", dir: "projects", component: "Projects" },
  ...PROJECT_SLUGS.map((slug) => ({
    route: `/projects/${slug}`,
    dir: `projects/${slug}`,
    component: `Project${pascal(slug)}`,
  })),
  { route: "/dao", dir: "dao", component: "Dao" },
  { route: "/fungip", dir: "fungip", component: "Fungip" },
  { route: "/proposal", dir: "proposal", component: "Proposal" },
  { route: "/privacy-policy", dir: "privacy-policy", component: "PrivacyPolicy" },
  { route: "/terms-of-service", dir: "terms-of-service", component: "TermsOfService" },
  // The Blocks token stub moved to /blocks-token (middleware rewrites /token there on Blocks hosts),
  // so the apex /token is the live Webflow page plus our internal "Get MYCO" portal (#get-myco).
  {
    route: "/token",
    dir: "token",
    component: "TokenMarketing",
    extraImport: 'import GetMycoPortal from "@/components/site/GetMycoPortal";',
    extraJsx: "<GetMycoPortal />",
  },
];

/** Paths served by the (marketing) route group. Anything else gets a full-page <a>. */
const MARKETING_PREFIXES = PAGES.filter((p) => !p.noRoute).map((p) => p.route);
MARKETING_PREFIXES.push("/store");

function isMarketingPath(href) {
  const pathname = href.split(/[?#]/)[0] || "/";
  if (pathname === "/") return true;
  return MARKETING_PREFIXES.some((p) => p !== "/" && (pathname === p || pathname.startsWith(`${p}/`)));
}

/* ------------------------------------------------------------------------------------------ */
/* Assets                                                                                      */
/* ------------------------------------------------------------------------------------------ */

// Balanced "(2)" is part of a filename; an unbalanced ")" closes a CSS url().
const CDN_HOST_SRC =
  String.raw`(?:https?:)?\/\/(?:cdn\.prod\.website-files\.com|d3e54v103j8qbb\.cloudfront\.net|uploads-ssl\.webflow\.com|assets\.website-files\.com|global-uploads\.webflow\.com|assets-global\.website-files\.com)\/(?:[^\s"'(),]|\([^\s"'()]*\))+`;
const CDN_HOST_RE = new RegExp(CDN_HOST_SRC, "gi");
const CDN_HOST_TEST = new RegExp(CDN_HOST_SRC, "i");

const stats = { copiedFromScrape: 0, fetchedLive: 0, fetchedUrls: [], skipped: [] };
const assetMap = new Map(); // absolute url -> public path
const usedNames = new Map(); // category/name -> url

function categoryFor(name) {
  const ext = path.extname(name).toLowerCase();
  if (ext === ".css") return "css";
  if (ext === ".js") return "js";
  if ([".ttf", ".otf", ".woff", ".woff2", ".eot"].includes(ext)) return "fonts";
  return "img";
}

function safeDecode(s) {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

function sanitizeName(name) {
  return name
    .replace(/__[0-9a-f]{8}(?=\.[a-z0-9]+$)/i, "")
    .replace(/[^A-Za-z0-9._-]+/g, "-")
    .replace(/-{2,}/g, "-");
}

function scrapeCandidates(u) {
  const host = u.host;
  const raw = u.pathname.replace(/^\//, "");
  const decoded = safeDecode(raw);
  const list = [path.join(SITE, host, ...raw.split("/")), path.join(SITE, host, ...decoded.split("/"))];
  return [...new Set(list)];
}

function findInScrape(u) {
  for (const p of scrapeCandidates(u)) if (fs.existsSync(p) && fs.statSync(p).isFile()) return p;
  // Scraper sometimes appends __<hash> before the extension.
  const raw = u.pathname.replace(/^\//, "");
  const dir = path.join(SITE, u.host, ...path.posix.dirname(raw).split("/"));
  if (!fs.existsSync(dir)) return null;
  const base = path.posix.basename(raw);
  const ext = path.extname(base);
  const stem = base.slice(0, base.length - ext.length);
  const match = fs.readdirSync(dir).find((f) => f.startsWith(`${stem}__`) && f.endsWith(ext));
  return match ? path.join(dir, match) : null;
}

async function fetchBuffer(url) {
  const res = await fetch(url, { headers: { "user-agent": "Mozilla/5.0 (mycodao-webflow-import)" } });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return Buffer.from(await res.arrayBuffer());
}

function publicPathFor(url, preferredName) {
  const u = new URL(url);
  const base = preferredName || sanitizeName(safeDecode(path.posix.basename(u.pathname)));
  const cat = categoryFor(base);
  let name = base;
  const key = () => `${cat}/${name}`;
  if (usedNames.has(key()) && usedNames.get(key()) !== url) {
    const ext = path.extname(base);
    const hash = createHash("sha1").update(url).digest("hex").slice(0, 6);
    name = `${base.slice(0, base.length - ext.length)}-${hash}${ext}`;
  }
  usedNames.set(key(), url);
  return { cat, name, publicPath: `${PUBLIC_BASE}/${cat}/${name}` };
}

/** Pre-pass collects every URL so writes can happen in one async batch. */
const pendingAssets = new Map(); // url -> { cat, name, publicPath, transform? }

function normalizeAssetUrl(raw) {
  let url = raw.startsWith("//") ? `https:${raw}` : raw;
  url = url.replace(/^http:/, "https:");
  return url;
}

function registerAsset(raw, opts = {}) {
  const url = normalizeAssetUrl(raw);
  if (assetMap.has(url)) return assetMap.get(url);
  const entry = publicPathFor(url, opts.name);
  pendingAssets.set(url, { ...entry, transform: opts.transform });
  assetMap.set(url, entry.publicPath);
  return entry.publicPath;
}

function rewriteAssetUrls(text) {
  return text.replace(CDN_HOST_RE, (m) => {
    if (/shopyflow/i.test(m)) {
      stats.skipped.push(m);
      return "";
    }
    return registerAsset(m);
  });
}

async function materializeAssets() {
  for (const [url, entry] of pendingAssets) {
    const dest = path.join(OUT_ASSETS, entry.cat, entry.name);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    let buf;
    const u = new URL(url);
    const local = u.host === "i.imgur.com" ? null : findInScrape(u);
    if (local) {
      buf = fs.readFileSync(local);
      stats.copiedFromScrape++;
    } else {
      if (OFFLINE) throw new Error(`Missing from scrape and --offline set: ${url}`);
      buf = await fetchBuffer(url);
      stats.fetchedLive++;
      stats.fetchedUrls.push(url);
    }
    if (entry.transform) buf = Buffer.from(await entry.transform(buf.toString("utf8")), "utf8");
    fs.writeFileSync(dest, buf);
  }
}

/* ------------------------------------------------------------------------------------------ */
/* CSS + JS                                                                                    */
/* ------------------------------------------------------------------------------------------ */

async function cssTransform(css) {
  return rewriteAssetUrls(css);
}

function replaceOnce(src, find, repl, label) {
  const count = src.split(find).length - 1;
  if (count !== 1) throw new Error(`JS patch "${label}" expected 1 match, found ${count}`);
  return src.replace(find, () => repl);
}

/** Strips Webflow-hosted calls (badge, editor, commerce) from the self-hosted runtime. */
function patchSchunk8e966(js) {
  let out = js;
  out = replaceOnce(out, "s&&!o&&(", "!1&&(", "brand badge gate");
  out = replaceOnce(out, "https://d3e54v103j8qbb.cloudfront.net/img/webflow-badge-icon-d2.89e12c322e.svg", "", "badge icon");
  out = replaceOnce(out, "https://d3e54v103j8qbb.cloudfront.net/img/webflow-badge-text-d2.c82cec3b78.svg", "", "badge text");
  out = replaceOnce(out, "https://webflow.com?utm_campaign=brandjs", "", "badge link");
  out = replaceOnce(
    out,
    'i.define("edit",e.exports=function(e,t,n){',
    'i.define("edit",e.exports=function(e,t,n){return{exit:1};',
    "editor loader",
  );
  out = replaceOnce(out, "https://editor-api.webflow.com/api/editor/view", "", "editor api view");
  out = replaceOnce(out, '"https://editor-api.webflow.com"+n', '""+n', "editor api host");
  out = replaceOnce(out, "https://webflow.com/external/designer/", "", "designer link");
  out = replaceOnce(
    out,
    'Webflow.require("commerce")&&Webflow.require("commerce").init({siteId:"67cf17c9273c4a2f0d9df536",apiUrl:"https://render.webflow.com"})',
    "void 0",
    "commerce init",
  );
  return out;
}

const JS_FILES = [
  { url: "https://d3e54v103j8qbb.cloudfront.net/js/jquery-3.5.1.min.dc5e7f18c8.js", name: "jquery-3.5.1.min.dc5e7f18c8.js" },
  { url: `https://cdn.prod.website-files.com/${WF_SITE_ID}/js/webflow.schunk.1a807f015b216e46.js` },
  { url: `https://cdn.prod.website-files.com/${WF_SITE_ID}/js/webflow.schunk.8e966677adc36401.js`, transform: patchSchunk8e966 },
  { url: `https://cdn.prod.website-files.com/${WF_SITE_ID}/js/webflow.ac175495.f707071250100fec.js` },
];

/* ------------------------------------------------------------------------------------------ */
/* HTML -> JSX                                                                                 */
/* ------------------------------------------------------------------------------------------ */

const VOID = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"]);
const NO_WS_PARENTS = new Set(["table", "thead", "tbody", "tfoot", "tr", "colgroup", "select", "ul", "ol"]);
const ATTR = {
  class: "className",
  for: "htmlFor",
  tabindex: "tabIndex",
  srcset: "srcSet",
  crossorigin: "crossOrigin",
  maxlength: "maxLength",
  minlength: "minLength",
  autocomplete: "autoComplete",
  autoplay: "autoPlay",
  playsinline: "playsInline",
  allowfullscreen: "allowFullScreen",
  frameborder: "frameBorder",
  readonly: "readOnly",
  novalidate: "noValidate",
  referrerpolicy: "referrerPolicy",
  colspan: "colSpan",
  rowspan: "rowSpan",
  enctype: "encType",
  "accept-charset": "acceptCharset",
  datetime: "dateTime",
  spellcheck: "spellCheck",
  contenteditable: "contentEditable",
  hreflang: "hrefLang",
  inputmode: "inputMode",
  srcdoc: "srcDoc",
  "xlink:href": "xlinkHref",
  "xml:space": "xmlSpace",
  "xmlns:xlink": "xmlnsXlink",
};
const BOOLEAN = new Set([
  "required",
  "disabled",
  "multiple",
  "hidden",
  "autoPlay",
  "muted",
  "loop",
  "playsInline",
  "allowFullScreen",
  "noValidate",
  "readOnly",
  "defer",
  "async",
  "open",
  "checked",
  "selected",
]);
const INPUT_VALUE_OK = new Set(["submit", "button", "reset", "hidden", "image", "checkbox", "radio"]);

const camel = (s) => s.replace(/-([a-z])/g, (_, c) => c.toUpperCase());

function styleToObject(style) {
  const entries = [];
  for (const decl of style.split(/;(?![^(]*\))/)) {
    const i = decl.indexOf(":");
    if (i < 0) continue;
    const prop = decl.slice(0, i).trim();
    const value = decl.slice(i + 1).trim();
    if (!prop) continue;
    let key;
    if (prop.startsWith("--")) key = JSON.stringify(prop);
    else if (prop.startsWith("-ms-")) key = camel(prop.slice(1));
    else if (prop.startsWith("-")) {
      const c = camel(prop.slice(1));
      key = c[0].toUpperCase() + c.slice(1);
    } else key = camel(prop);
    entries.push(`${key}: ${JSON.stringify(rewriteAssetUrls(value))}`);
  }
  return `{{ ${entries.join(", ")} }}`;
}

function jsxAttrValue(v) {
  if (/["\\{}&\n\r]/.test(v)) return `{${JSON.stringify(v)}}`;
  return `"${v}"`;
}

function rewriteHref(href) {
  if (!href) return href;
  let h = href.trim();
  // "Get MYCO" used to leave for app.bio.xyz; it now opens the internal portal on /token.
  if (/^https?:\/\/app\.bio\.xyz/i.test(h)) return "/token#get-myco";
  const m = h.match(/^https?:\/\/(?:www\.)?mycodao\.com(\/[^\s]*)?$/i);
  if (m) {
    const u = new URL(h);
    h = `${u.pathname || "/"}${u.search}${u.hash}`;
  }
  return h;
}

function jsString(s) {
  return JSON.stringify(s).replace(/\u00a0/g, "\\u00a0");
}

/**
 * Converts a node-html-parser element tree into JSX source.
 * ctx: { imports:Set, chrome:boolean, forms:[], pageSlug, warnings:[] }
 */
function emitChildren(el, ctx, depth, inSvg) {
  const out = [];
  const pad = "  ".repeat(depth);
  const parentTag = (el.rawTagName || "").toLowerCase();
  for (const child of el.childNodes) {
    if (child.nodeType === 3) {
      const text = child.text.replace(/[ \t\n\r\f]+/g, " ");
      if (text === "") continue;
      if (text === " ") {
        if (inSvg || NO_WS_PARENTS.has(parentTag)) continue;
        out.push(`${pad}{" "}`);
        continue;
      }
      if (/^[^{}<>"'&\u00a0`]+$/.test(text) && !/^\s|\s$/.test(text)) out.push(`${pad}${text}`);
      else out.push(`${pad}{${jsString(text)}}`);
      continue;
    }
    if (child.nodeType === 1) out.push(...emitElement(child, ctx, depth, inSvg));
  }
  return out;
}

function emitElement(el, ctx, depth, inSvgParent = false) {
  const pad = "  ".repeat(depth);
  let tag = el.rawTagName;
  const lower = tag.toLowerCase();
  const inSvg = inSvgParent || lower === "svg";
  if (lower === "script" || lower === "noscript") return [];
  const attrs = { ...el.attributes };
  const classList = (attrs.class || "").split(/\s+/).filter(Boolean);

  if (lower === "a" && classList.includes("w-webflow-badge")) return [];

  // Forms: wrap the Webflow form block in a client component that posts to /api/forms/<name>.
  if (lower === "div" && classList.includes("w-form")) {
    const done = el.childNodes.find((n) => n.nodeType === 1 && (n.attributes.class || "").includes("w-form-done"));
    const fail = el.childNodes.find((n) => n.nodeType === 1 && (n.attributes.class || "").includes("w-form-fail"));
    const formName = ctx.forms.length ? `${ctx.pageSlug}-${ctx.forms.length + 1}` : ctx.pageSlug;
    ctx.forms.push(formName);
    ctx.imports.add('import WfForm from "@/components/wf/WfForm";');
    const props = [
      `form="${formName}"`,
      `className=${jsxAttrValue(attrs.class)}`,
      done ? `successClassName=${jsxAttrValue(done.attributes.class)}` : null,
      done ? `successText={${jsString(done.text.trim())}}` : null,
      fail ? `errorClassName=${jsxAttrValue(fail.attributes.class)}` : null,
    ].filter(Boolean);
    const inner = el.childNodes.filter((n) => n !== done && n !== fail);
    const fake = { rawTagName: "div", childNodes: inner };
    return [`${pad}<WfForm ${props.join(" ")}>`, ...emitChildren(fake, ctx, depth + 1, false), `${pad}</WfForm>`];
  }

  // Inline <style> blocks (Webflow embeds) are kept verbatim.
  if (lower === "style") {
    return [`${pad}<style dangerouslySetInnerHTML={{ __html: ${JSON.stringify(rewriteAssetUrls(el.innerHTML))} }} />`];
  }

  let component = tag;
  const props = [];

  // Without JS the form still posts to the API route instead of putting answers in a GET query string.
  if (lower === "form" && ctx.forms.length) {
    attrs.method = "post";
    attrs.action = `/api/forms/${ctx.forms[ctx.forms.length - 1]}`;
  }

  if (lower === "a" && attrs.href !== undefined) {
    let href = rewriteHref(attrs.href);
    // Dead Webflow placeholder links ("#") on real CTAs: point them where their desktop twins go.
    // Documented deviation from live (live ships these as no-op "#" links).
    if (href === "#" && !ctx.chrome) {
      const label = (el.text || "").replace(/\s+/g, " ").trim().toLowerCase();
      if (label === "join mycodao") {
        href = "https://discord.gg/srr3tJBExX";
        attrs.target = "_blank";
      } else if (label === "submit project") href = "/proposal";
    }
    attrs.href = href;
    const internal = href.startsWith("/") && !href.startsWith("//");
    // External links that became internal routes (app.bio.xyz -> /token) open in the same tab.
    if (internal && attrs.target === "_blank") delete attrs.target;
    if (internal && ctx.chrome) {
      component = "WfNavLink";
      ctx.imports.add('import WfNavLink from "@/components/wf/WfNavLink";');
      attrs.class = classList.filter((c) => c !== "w--current").join(" ");
      if (!attrs.class) delete attrs.class;
      delete attrs["aria-current"];
    } else if (internal && isMarketingPath(href)) {
      component = "Link";
      ctx.imports.add('import Link from "next/link";');
    }
    if (attrs.target === "_blank" && !attrs.rel) attrs.rel = "noopener noreferrer";
  }

  // Logos and above-the-fold images must not be lazy: a lazy <img> inside a width-less flex item
  // collapses to 0x0 until it loads, and hero art stays hidden. Chrome (navbar/footer) is always eager.
  if (lower === "img") {
    ctx.imgCount = (ctx.imgCount || 0) + 1;
    if (ctx.chrome || ctx.imgCount <= 4) attrs.loading = "eager";
  }

  if (lower === "iframe" && !attrs.title) {
    attrs.title = /dexscreener/i.test(attrs.src || "") ? "DEX Screener MYCO chart" : "Embedded content";
  }

  let textareaDefault = null;
  if (lower === "textarea") {
    const t = el.text;
    if (t) textareaDefault = t;
  }

  for (const [rawKey, rawVal] of Object.entries(attrs)) {
    const keyLower = rawKey.toLowerCase();
    if (keyLower.startsWith("on")) continue;
    let val = rawVal ?? "";
    if (keyLower === "style") {
      if (val.trim()) props.push(`style=${styleToObject(val)}`);
      continue;
    }
    if (/^(src|srcset|href|poster|data-src|data-poster-url|data-video-urls|content)$/.test(keyLower) || CDN_HOST_TEST.test(val)) {
      val = rewriteAssetUrls(val);
    }
    let key = ATTR[keyLower] || rawKey;
    if (inSvg && !keyLower.startsWith("data-") && !keyLower.startsWith("aria-") && rawKey.includes("-")) key = camel(rawKey);
    if (lower === "input" && keyLower === "value" && !INPUT_VALUE_OK.has((attrs.type || "text").toLowerCase())) key = "defaultValue";
    if (lower === "input" && keyLower === "checked") key = "defaultChecked";
    if (lower === "option" && keyLower === "selected") continue;
    if (BOOLEAN.has(key) || key === "defaultChecked") {
      props.push(key);
      continue;
    }
    props.push(`${key}=${jsxAttrValue(val)}`);
  }
  if (textareaDefault !== null) props.push(`defaultValue={${jsString(textareaDefault)}}`);

  const open = props.length ? `<${component} ${props.join(" ")}` : `<${component}`;
  if (VOID.has(lower) || lower === "textarea") return [`${pad}${open} />`];
  const children = emitChildren(el, ctx, depth + 1, inSvg);
  if (!children.length) return [`${pad}${open} />`];
  return [`${pad}${open}>`, ...children, `${pad}</${component}>`];
}

/* ------------------------------------------------------------------------------------------ */
/* Pages                                                                                       */
/* ------------------------------------------------------------------------------------------ */

function readPage(dir) {
  const file = path.join(SITE, "mycodao.com", ...(dir ? dir.split("/") : []), "index.html");
  const html = fs.readFileSync(file, "utf8");
  const root = parse(html, { comment: false, blockTextElements: { script: true, noscript: true, style: true, pre: true } });
  return { html, root };
}

function metaContent(head, sel) {
  const el = head.querySelector(sel);
  return el ? el.getAttribute("content") : undefined;
}

function extractMetadata(root, route) {
  const head = root.querySelector("head");
  const title = head.querySelector("title")?.text?.trim();
  const description = metaContent(head, 'meta[name="description"]');
  const ogTitle = metaContent(head, 'meta[property="og:title"]');
  const ogDescription = metaContent(head, 'meta[property="og:description"]');
  const ogImage = metaContent(head, 'meta[property="og:image"]');
  const ogType = metaContent(head, 'meta[property="og:type"]');
  const twTitle = metaContent(head, 'meta[name="twitter:title"]');
  const twDescription = metaContent(head, 'meta[name="twitter:description"]');
  const twImage = metaContent(head, 'meta[name="twitter:image"]');
  const twCard = metaContent(head, 'meta[name="twitter:card"]');
  const localImage = (u) => {
    if (!u) return undefined;
    if (u === OG_IMAGE_URL) return registerAsset(OG_IMAGE_URL, { name: OG_IMAGE_NAME });
    return rewriteAssetUrls(u);
  };
  const meta = { title, alternates: { canonical: route } };
  // null stops Next from inheriting the root layout description where the live page has none.
  meta.description = description || null;
  if (ogTitle || ogDescription || ogImage || ogType) {
    meta.openGraph = {};
    if (ogTitle) meta.openGraph.title = ogTitle;
    if (ogDescription) meta.openGraph.description = ogDescription;
    if (ogImage) meta.openGraph.images = [localImage(ogImage)];
    if (ogType) meta.openGraph.type = ogType;
  }
  if (twTitle || twDescription || twImage || twCard) {
    meta.twitter = {};
    if (twCard) meta.twitter.card = twCard;
    if (twTitle) meta.twitter.title = twTitle;
    if (twDescription) meta.twitter.description = twDescription;
    if (twImage) meta.twitter.images = [localImage(twImage)];
  }
  return meta;
}

function serializeObject(obj, depth = 0) {
  const pad = "  ".repeat(depth + 1);
  const end = "  ".repeat(depth);
  if (Array.isArray(obj)) return `[${obj.map((v) => serializeObject(v, depth + 1)).join(", ")}]`;
  if (obj && typeof obj === "object") {
    const lines = Object.entries(obj).map(([k, v]) => `${pad}${/^[A-Za-z_$][\w$]*$/.test(k) ? k : JSON.stringify(k)}: ${serializeObject(v, depth + 1)},`);
    return `{\n${lines.join("\n")}\n${end}}`;
  }
  return JSON.stringify(obj);
}

const GENERATED = "// Generated by scripts/webflow-import/import.mjs. Edit the importer, not this file.";

function componentFile(name, bodyLines, imports) {
  const header = [GENERATED, "/* eslint-disable @next/next/no-img-element */", ...[...imports].sort()];
  return `${header.join("\n")}\n\nexport default function ${name}() {\n  return (\n    <>\n${bodyLines.join("\n")}\n    </>\n  );\n}\n`;
}

function stripCurrent(html) {
  return html.replace(/\s?w--current/g, "").replace(/ aria-current="page"/g, "");
}

function routeFilePath(route) {
  if (route === "/") return path.join(OUT_ROUTES, "page.js");
  return path.join(OUT_ROUTES, ...route.slice(1).split("/"), "page.js");
}

function write(file, content) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
}

async function main() {
  if (!fs.existsSync(SITE)) throw new Error(`Scrape not found at ${SITE}`);
  fs.rmSync(OUT_ASSETS, { recursive: true, force: true });
  fs.rmSync(OUT_PAGES, { recursive: true, force: true });

  // CSS (url() rewritten) and runtime JS.
  const cssUrl = `https://cdn.prod.website-files.com/${WF_SITE_ID}/css/mycodao.webflow.shared.7f80e7de8.css`;
  registerAsset(cssUrl, { transform: cssTransform });
  for (const js of JS_FILES) registerAsset(js.url, { name: js.name, transform: js.transform });
  const faviconPath = registerAsset(`https://cdn.prod.website-files.com/${WF_SITE_ID}/67d4462eb09c81f0916ba8f7_Favicon.png`);
  const webclipPath = registerAsset(`https://cdn.prod.website-files.com/${WF_SITE_ID}/67d4466270e6281fac2f8420_Webclip_White.png`);

  const pageIds = {};
  const chrome = { navbar: null, footer: null, navbarKey: null, footerKey: null, mainAttrs: null };
  const warnings = [];
  let globalCss = null;

  for (const page of PAGES) {
    const { root } = readPage(page.dir);
    const html = root.querySelector("html");
    pageIds[page.route] = html.getAttribute("data-wf-page");
    if (html.getAttribute("data-wf-site") !== WF_SITE_ID) warnings.push(`${page.route}: unexpected data-wf-site`);

    const body = root.querySelector("body");
    const wrapper = body.childNodes.find((n) => n.nodeType === 1 && n.classList?.contains("page-wrapper"));
    if (!wrapper) throw new Error(`${page.route}: no .page-wrapper`);
    const wrapperKids = wrapper.childNodes.filter((n) => n.nodeType === 1);
    const globalStyles = wrapperKids.find((n) => n.classList.contains("global-styles"));
    const main = wrapperKids.find((n) => n.rawTagName.toLowerCase() === "main");
    const navbar = wrapperKids.find((n) => n !== globalStyles && n !== main);
    const extra = wrapperKids.filter((n) => n !== globalStyles && n !== main && n !== navbar);
    if (!main || !navbar) throw new Error(`${page.route}: unexpected page-wrapper structure`);
    if (extra.length) warnings.push(`${page.route}: ${extra.length} extra page-wrapper children ignored`);
    const otherBody = body.childNodes.filter((n) => n.nodeType === 1 && n !== wrapper && n.rawTagName.toLowerCase() !== "script");
    if (otherBody.length) warnings.push(`${page.route}: ${otherBody.length} non-script body children ignored`);

    if (globalStyles) {
      const css = globalStyles.querySelector("style")?.innerHTML ?? "";
      if (globalCss === null) globalCss = css;
      else if (css !== globalCss) warnings.push(`${page.route}: global-styles embed differs from home`);
    }

    const mainKids = main.childNodes.filter((n) => n.nodeType === 1);
    const footer = mainKids[mainKids.length - 1];
    if (!footer.classList.contains("footer_section")) throw new Error(`${page.route}: footer_section is not the last child of main`);

    const navKey = stripCurrent(navbar.toString());
    const footKey = stripCurrent(footer.toString());
    if (!chrome.navbar) {
      chrome.navbar = navbar;
      chrome.footer = footer;
      chrome.navbarKey = navKey;
      chrome.footerKey = footKey;
      chrome.mainAttrs = { ...main.attributes };
    } else {
      if (navKey !== chrome.navbarKey) warnings.push(`${page.route}: navbar differs from home (home version used)`);
      if (footKey !== chrome.footerKey) warnings.push(`${page.route}: footer differs from home (home version used)`);
    }

    const ctx = { imports: new Set(), chrome: false, forms: [], pageSlug: page.route === "/" ? "home" : page.route.split("/").pop(), warnings };
    const lines = [];
    for (const n of mainKids.slice(0, -1)) lines.push(...emitElement(n, ctx, 3));
    write(path.join(OUT_PAGES, `${page.component}.jsx`), componentFile(page.component, lines, ctx.imports));

    page.metadata = extractMetadata(root, page.route);
    page.forms = ctx.forms;
  }

  // Shared chrome.
  for (const [name, el] of [
    ["WfNavbar", chrome.navbar],
    ["WfFooter", chrome.footer],
  ]) {
    const ctx = { imports: new Set(), chrome: true, forms: [], pageSlug: name, warnings };
    const lines = emitElement(el, ctx, 2);
    const header = [GENERATED, "/* eslint-disable @next/next/no-img-element */", ...[...ctx.imports].sort()];
    write(path.join(OUT_COMPONENTS, `${name}.jsx`), `${header.join("\n")}\n\nexport default function ${name}() {\n  return (\n${lines.join("\n")}\n  );\n}\n`);
  }

  // Global styles embed -> shared CSS file.
  write(path.join(OUT_ASSETS, "css", "mycodao-global-styles.css"), `/* Webflow global-styles embed from mycodao.com */\n${rewriteAssetUrls(globalCss || "")}\n`);

  // Page id map (store pages reuse the privacy-policy id: same chrome, no page-specific interactions).
  const idLines = Object.entries(pageIds).map(([route, id]) => `  ${JSON.stringify(route)}: ${JSON.stringify(id)},`);
  write(
    path.join(OUT_COMPONENTS, "page-ids.js"),
    `${GENERATED}\n\nexport const WF_SITE_ID = ${JSON.stringify(WF_SITE_ID)};\n\nexport const WF_PAGE_IDS = {\n${idLines.join("\n")}\n};\n\nexport const WF_FALLBACK_PAGE_ID = WF_PAGE_IDS["/privacy-policy"];\n\nexport function wfPageIdFor(pathname) {\n  const clean = pathname && pathname !== "/" ? pathname.replace(/\\/+$/, "") : "/";\n  return WF_PAGE_IDS[clean] || WF_FALLBACK_PAGE_ID;\n}\n`,
  );

  write(
    path.join(OUT_COMPONENTS, "assets.js"),
    `${GENERATED}\n\nexport const WF_FAVICON = ${JSON.stringify(faviconPath)};\nexport const WF_WEBCLIP = ${JSON.stringify(webclipPath)};\n\nexport const WF_RUNTIME_SCRIPTS = ${serializeObject(JS_FILES.map((j) => assetMap.get(normalizeAssetUrl(j.url))))};\n`,
  );

  // Route files.
  for (const page of PAGES) {
    if (page.noRoute) continue;
    const extraImport = page.extraImport ? `${page.extraImport}\n` : "";
    const body = page.extraJsx
      ? `  return (\n    <>\n      <${page.component} />\n      ${page.extraJsx}\n    </>\n  );`
      : `  return <${page.component} />;`;
    const content = `${GENERATED}\nimport ${page.component} from "@/components/wf/pages/${page.component}";\n${extraImport}\nexport const metadata = ${serializeObject(page.metadata)};\n\nexport default function Page() {\n${body}\n}\n`;
    write(routeFilePath(page.route), content);
  }

  // Map iteration also visits assets registered while transforming CSS.
  await materializeAssets();

  const files = [];
  const walk = (d) => {
    for (const f of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, f.name);
      if (f.isDirectory()) walk(p);
      else files.push(fs.statSync(p).size);
    }
  };
  walk(OUT_ASSETS);
  const byCat = {};
  for (const e of pendingAssets.values()) byCat[e.cat] = (byCat[e.cat] || 0) + 1;

  console.log(
    JSON.stringify(
      {
        pages: PAGES.length,
        forms: PAGES.flatMap((p) => p.forms || []),
        assets: pendingAssets.size,
        byCategory: byCat,
        copiedFromScrape: stats.copiedFromScrape,
        fetchedLive: stats.fetchedLive,
        fetchedUrls: stats.fetchedUrls,
        skipped: stats.skipped,
        wfFolderBytes: files.reduce((a, b) => a + b, 0),
        mainAttrs: chrome.mainAttrs,
        warnings,
      },
      null,
      2,
    ),
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
