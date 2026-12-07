import Link from "next/link";
import { notFound } from "next/navigation";
import AddToCartButton from "@/components/site/AddToCartButton";
import { formatMoney, getProductByHandle } from "@/lib/shopify/storefront";

export const revalidate = 60;

export async function generateMetadata({ params }) {
  const result = await getProductByHandle(params.handle);
  if (!result.ok) return { title: "Store | MycoDAO" };
  return {
    title: `${result.product.title} | MycoDAO Store`,
    description: result.product.description?.slice(0, 160),
    alternates: { canonical: `/store/${params.handle}` },
  };
}

function BackToStore() {
  return (
    <Link href="/store" className="button is-secondary is-small w-button">
      ← Store
    </Link>
  );
}

export default async function ProductPage({ params }) {
  const result = await getProductByHandle(params.handle);
  if (!result.ok && result.reason === "not_found") notFound();

  if (!result.ok) {
    return (
      <section className="project_hero">
        <div className="margin-global">
          <div className="container-large">
            <div className="padding-top padding-xxlarge">
              <div className="max-width-large align-center text-align-center">
                <div className="form_message-error">
                  <div>Store temporarily unavailable</div>
                </div>
                <div className="margin-top margin-medium">
                  <BackToStore />
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    );
  }

  const { product } = result;
  const variant = product.variants.nodes.find((candidate) => candidate.availableForSale) ?? product.variants.nodes[0];
  const [primaryImage, ...extraImages] = product.images.nodes;

  return (
    <section className="project_hero">
      <div className="margin-global">
        <div className="container-large">
          <div className="padding-top padding-xxlarge">
            <BackToStore />
            <div className="margin-top margin-medium">
              <div className="project_content-wrapper" style={{ gap: "3rem" }}>
                {primaryImage ? (
                  <div className="project_image-wrapper">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={primaryImage.url}
                      alt={primaryImage.altText || product.title}
                      width={primaryImage.width}
                      height={primaryImage.height}
                      style={{ width: "100%", height: "100%", objectFit: "cover" }}
                    />
                  </div>
                ) : null}
                <div className="max-width-large">
                  <h1 className="heading-style-h2">{product.title}</h1>
                  {variant ? (
                    <div className="margin-top margin-small">
                      <p className="heading-style-h5">{formatMoney(variant.price)}</p>
                    </div>
                  ) : null}
                  {/* descriptionHtml comes from the store owner's Shopify admin. */}
                  <div className="margin-top margin-medium">
                    <div className="text-rich-text" dangerouslySetInnerHTML={{ __html: product.descriptionHtml }} />
                  </div>
                  <div className="margin-top margin-medium">
                    {variant ? (
                      <AddToCartButton variantId={variant.id} isAvailable={variant.availableForSale} />
                    ) : (
                      <p className="text-size-regular">No purchasable variant.</p>
                    )}
                  </div>
                </div>
                {extraImages.map((image) => (
                  <div className="project_image-wrapper" key={image.url}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={image.url}
                      alt={image.altText || product.title}
                      width={image.width}
                      height={image.height}
                      loading="lazy"
                      style={{ width: "100%", height: "100%", objectFit: "cover" }}
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
