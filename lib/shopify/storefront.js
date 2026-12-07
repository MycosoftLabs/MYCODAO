/**
 * Shopify Storefront API client (server-side only).
 * Env (names only, values live in .env.local / ECS task secrets):
 *   SHOPIFY_STORE_DOMAIN                 e.g. igwyn9-zx.myshopify.com
 *   SHOPIFY_STOREFRONT_ACCESS_TOKEN      private/public Storefront token (never NEXT_PUBLIC_*)
 *   SHOPIFY_STOREFRONT_API_VERSION       e.g. 2026-10
 * No mock data: when unconfigured or failing, callers get { ok: false, reason } and render an honest state.
 */

const DEFAULT_API_VERSION = "2026-10";

export function getShopifyConfig() {
  const domain = process.env.SHOPIFY_STORE_DOMAIN?.trim();
  const token = process.env.SHOPIFY_STOREFRONT_ACCESS_TOKEN?.trim();
  const version = process.env.SHOPIFY_STOREFRONT_API_VERSION?.trim() || DEFAULT_API_VERSION;
  return { domain, token, version, isConfigured: Boolean(domain && token) };
}

async function storefrontFetch(query, variables = {}, { revalidate = 60 } = {}) {
  const { domain, token, version, isConfigured } = getShopifyConfig();
  if (!isConfigured) return { ok: false, reason: "not_configured" };

  try {
    const response = await fetch(`https://${domain}/api/${version}/graphql.json`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Shopify-Storefront-Access-Token": token,
      },
      body: JSON.stringify({ query, variables }),
      next: { revalidate },
    });
    if (!response.ok) return { ok: false, reason: `http_${response.status}` };
    const json = await response.json();
    if (json.errors?.length) return { ok: false, reason: "graphql_error", detail: json.errors[0]?.message };
    return { ok: true, data: json.data };
  } catch {
    return { ok: false, reason: "network_error" };
  }
}

const PRODUCT_FIELDS = `
  id
  handle
  title
  description
  availableForSale
  featuredImage { url altText width height }
  priceRange { minVariantPrice { amount currencyCode } }
`;

export async function getProducts(first = 24) {
  const result = await storefrontFetch(
    `query Products($first: Int!) { products(first: $first, sortKey: BEST_SELLING) { nodes { ${PRODUCT_FIELDS} } } }`,
    { first },
  );
  if (!result.ok) return result;
  return { ok: true, products: result.data.products.nodes };
}

export async function getProductByHandle(handle) {
  const result = await storefrontFetch(
    `query Product($handle: String!) {
      product(handle: $handle) {
        ${PRODUCT_FIELDS}
        descriptionHtml
        images(first: 8) { nodes { url altText width height } }
        variants(first: 50) { nodes { id title availableForSale price { amount currencyCode } } }
      }
    }`,
    { handle },
  );
  if (!result.ok) return result;
  if (!result.data.product) return { ok: false, reason: "not_found" };
  return { ok: true, product: result.data.product };
}

/** Creates a cart with one line and returns Shopify's hosted checkout URL. */
export async function createCartCheckout(merchandiseId, quantity = 1) {
  const result = await storefrontFetch(
    `mutation CartCreate($lines: [CartLineInput!]) {
      cartCreate(input: { lines: $lines }) {
        cart { id checkoutUrl }
        userErrors { field message }
      }
    }`,
    { lines: [{ merchandiseId, quantity }] },
    { revalidate: 0 },
  );
  if (!result.ok) return result;
  const { cart, userErrors } = result.data.cartCreate;
  if (userErrors?.length || !cart) return { ok: false, reason: "cart_error", detail: userErrors?.[0]?.message };
  return { ok: true, cartId: cart.id, checkoutUrl: cart.checkoutUrl };
}

export function formatMoney({ amount, currencyCode }) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: currencyCode }).format(Number(amount));
}
