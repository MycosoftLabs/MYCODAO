import Link from "next/link";
import { notFound } from "next/navigation";
import AddToCartButton from "@/components/site/AddToCartButton";
import { formatMoney, getProductByHandle } from "@/lib/shopify/storefront";

export const revalidate = 60;

export async function generateMetadata({ params }) {
  const result = await getProductByHandle(params.handle);
  if (!result.ok) return { title: "Store | MycoDAO" };
  return { title: `${result.product.title} | MycoDAO Store`, description: result.product.description?.slice(0, 160) };
}

export default async function ProductPage({ params }) {
  const result = await getProductByHandle(params.handle);
  if (!result.ok && result.reason === "not_found") notFound();

  if (!result.ok) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center md:px-6">
        <p className="font-display text-2xl font-bold">Store temporarily unavailable</p>
        <Link href="/store" className="mt-4 inline-flex min-h-[44px] items-center text-sm hover:text-myco-red">
          ← Back to store
        </Link>
      </div>
    );
  }

  const { product } = result;
  const variant = product.variants.nodes.find((candidate) => candidate.availableForSale) ?? product.variants.nodes[0];

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 md:px-6 md:py-16">
      <Link href="/store" className="inline-flex min-h-[44px] items-center text-sm hover:text-myco-red">
        ← Store
      </Link>
      <div className="mt-4 grid gap-8 md:grid-cols-2">
        <div className="space-y-4">
          {product.images.nodes.map((image) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={image.url}
              src={image.url}
              alt={image.altText || product.title}
              width={image.width}
              height={image.height}
              loading="lazy"
              className="w-full rounded-2xl bg-myco-light-grey"
            />
          ))}
        </div>
        <div>
          <h1 className="font-display text-3xl font-bold md:text-4xl">{product.title}</h1>
          {variant ? <p className="mt-2 text-lg">{formatMoney(variant.price)}</p> : null}
          {/* descriptionHtml comes from the store owner's Shopify admin. */}
          <div
            className="prose mt-6 max-w-none text-myco-dark-grey"
            dangerouslySetInnerHTML={{ __html: product.descriptionHtml }}
          />
          <div className="mt-8">
            {variant ? (
              <AddToCartButton variantId={variant.id} isAvailable={variant.availableForSale} />
            ) : (
              <p className="text-sm text-myco-dark-grey">No purchasable variant.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
