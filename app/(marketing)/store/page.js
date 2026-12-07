import Link from "next/link";
import { formatMoney, getProducts } from "@/lib/shopify/storefront";

export const metadata = {
  title: "Store | MycoDAO",
  description: "The MycoDAO store.",
};

export const revalidate = 60;

function StoreNotice({ title, body }) {
  return (
    <div className="rounded-2xl border border-myco-medium-grey bg-myco-light-grey p-8 text-center">
      <p className="font-display text-xl font-bold">{title}</p>
      <p className="mt-2 text-sm text-myco-dark-grey">{body}</p>
    </div>
  );
}

export default async function StorePage() {
  const result = await getProducts();

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 md:px-6 md:py-16">
      <h1 className="font-display text-4xl font-bold md:text-5xl">Store</h1>

      <div className="mt-8">
        {!result.ok && result.reason === "not_configured" ? (
          <StoreNotice
            title="Store connection not configured"
            body="Shopify credentials are not set for this environment, so no products can be shown."
          />
        ) : !result.ok ? (
          <StoreNotice title="Store temporarily unavailable" body="We couldn't load products. Please try again shortly." />
        ) : result.products.length === 0 ? (
          <StoreNotice title="No products yet" body="Products will appear here once they are published in Shopify." />
        ) : (
          <ul className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {result.products.map((product) => (
              <li key={product.id}>
                <Link href={`/store/${product.handle}`} className="group block">
                  <div className="aspect-square overflow-hidden rounded-2xl bg-myco-light-grey">
                    {product.featuredImage ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={product.featuredImage.url}
                        alt={product.featuredImage.altText || product.title}
                        width={product.featuredImage.width}
                        height={product.featuredImage.height}
                        loading="lazy"
                        className="h-full w-full object-cover transition group-hover:scale-105"
                      />
                    ) : null}
                  </div>
                  <p className="mt-3 text-base font-medium">{product.title}</p>
                  <p className="text-sm text-myco-dark-grey">
                    {product.availableForSale ? formatMoney(product.priceRange.minVariantPrice) : "Sold out"}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
