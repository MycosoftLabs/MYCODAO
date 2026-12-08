import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Field rules mirror the live Webflow form markup (names, required flags, maxlength, input type). */
const FORM_SPECS = {
  proposal: {
    "Your-Name": { required: true, max: 256 },
    "Email-Address": { required: true, max: 256, type: "email" },
    "Affiliated-Institution": { max: 256 },
    "Twitter-X": { max: 256, type: "url" },
    LinkedIn: { max: 256, type: "url" },
    Discord: { max: 256, type: "url" },
    Github: { max: 256, type: "url" },
    "Professional-Background": { required: true, max: 5000 },
    "Brief-Overview": { required: true, max: 5000 },
    "Funding-Amount": { max: 256 },
    Referral: { max: 5000 },
    "Wallet-Address": { max: 256 },
  },
};

/** Form field name -> Supabase column. Table is RLS-locked; only this server route writes it. */
const FORM_STORES = {
  proposal: {
    table: "dao_proposals",
    columns: {
      "Your-Name": "name",
      "Email-Address": "email",
      "Affiliated-Institution": "affiliated_institution",
      "Twitter-X": "twitter_x",
      LinkedIn: "linkedin",
      Discord: "discord",
      Github: "github",
      "Professional-Background": "professional_background",
      "Brief-Overview": "brief_overview",
      "Funding-Amount": "funding_amount",
      Referral: "referral",
      "Wallet-Address": "wallet_address",
    },
  },
};

function isUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

async function readBody(request) {
  const contentType = request.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    const json = await request.json();
    return json && typeof json === "object" && !Array.isArray(json) ? json : null;
  }
  if (contentType.includes("form")) return Object.fromEntries(await request.formData());
  return null;
}

function validate(spec, body) {
  const errors = {};
  for (const [name, rule] of Object.entries(spec)) {
    const raw = body[name];
    const value = typeof raw === "string" ? raw.trim() : "";
    if (raw !== undefined && typeof raw !== "string") errors[name] = "Must be text";
    else if (!value) {
      if (rule.required) errors[name] = "Required";
    } else if (value.length > rule.max) errors[name] = `Must be at most ${rule.max} characters`;
    else if (rule.type === "email" && !EMAIL_RE.test(value)) errors[name] = "Must be a valid email address";
    else if (rule.type === "url" && !isUrl(value)) errors[name] = "Must be a valid URL";
  }
  return errors;
}

export async function POST(request, { params }) {
  const spec = Object.hasOwn(FORM_SPECS, params.form) ? FORM_SPECS[params.form] : null;
  if (!spec) return NextResponse.json({ error: "Unknown form" }, { status: 404 });

  let body;
  try {
    body = await readBody(request);
  } catch {
    body = null;
  }
  if (!body) return NextResponse.json({ error: "Invalid request body" }, { status: 400 });

  const errors = validate(spec, body);
  if (Object.keys(errors).length) {
    const summary = Object.entries(errors)
      .map(([name, message]) => `${name.replace(/-/g, " ")}: ${message}`)
      .join("; ");
    return NextResponse.json({ error: `Please check these fields. ${summary}`, fields: errors }, { status: 400 });
  }

  const store = FORM_STORES[params.form];
  const baseUrl = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim().replace(/\/$/, "");
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  if (!store || !baseUrl || !serviceKey) {
    return NextResponse.json({ error: "Form submissions are not connected yet" }, { status: 503 });
  }

  const row = {};
  for (const [field, column] of Object.entries(store.columns)) {
    const value = typeof body[field] === "string" ? body[field].trim() : "";
    if (value) row[column] = value;
  }

  try {
    const res = await fetch(`${baseUrl}/rest/v1/${store.table}`, {
      method: "POST",
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        "Content-Type": "application/json",
        Prefer: "return=minimal",
      },
      body: JSON.stringify(row),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      console.error(`forms/${params.form}: insert failed with HTTP ${res.status}`);
      return NextResponse.json({ error: "We could not save your submission. Please try again shortly." }, { status: 502 });
    }
  } catch (err) {
    console.error(`forms/${params.form}: insert error`, err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "We could not save your submission. Please try again shortly." }, { status: 502 });
  }

  return NextResponse.json({ ok: true });
}
