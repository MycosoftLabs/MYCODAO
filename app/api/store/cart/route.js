import { NextResponse } from "next/server";
import { createCartCheckout } from "@/lib/shopify/storefront";

export const dynamic = "force-dynamic";

/** POST { merchandiseId, quantity? } -> { checkoutUrl }. Checkout itself happens on Shopify. */
export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const merchandiseId = typeof body?.merchandiseId === "string" ? body.merchandiseId : "";
  const quantity = Number.isInteger(body?.quantity) ? Math.min(Math.max(body.quantity, 1), 20) : 1;
  if (!merchandiseId.startsWith("gid://shopify/ProductVariant/")) {
    return NextResponse.json({ error: "Invalid merchandiseId" }, { status: 400 });
  }

  const result = await createCartCheckout(merchandiseId, quantity);
  if (!result.ok) {
    const status = result.reason === "not_configured" ? 503 : 502;
    return NextResponse.json({ error: "Store unavailable", reason: result.reason }, { status });
  }
  return NextResponse.json({ checkoutUrl: result.checkoutUrl });
}
