import Link from "next/link";
import { formatMoney, getProducts } from "@/lib/shopify/storefront";

export const metadata = {
  title: "Store | MycoDAO",
  description: "The MycoDAO store.",
  alternates: { canonical: "/store" },
};

export const revalidate = 60;

const CORNER_CUTOUT = "/assets/mycodao/wf/img/67cf2ca7a4f0b05877264c41_corner-cutout.svg";

function StoreNotice({ title, body }) {
  return (
    <div className="max-width-large align-center text-align-center">
      <div className="form_message-error">
        <div>{title}</div>
      </div>
      <div className="margin-top margin-small">
        <p className="text-size-regular">{body}</p>
      </div>
    </div>
  );
}

export default async function StorePage() {
  const result = await getProducts();

  return (
    <>
      <section className="projects_hero-section">
        <div className="margin-global">
          <div className="container-large">
            <div className="padding-top padding-xxlarge">
              <div className="text-align-center">
                <h1 className="heading-style-h2">Store</h1>
              </div>
            </div>
          </div>
        </div>
      </section>
      <section className="projects_section">
        <div className="margin-global">
          <div className="container-large">
            <div className="padding-section-small">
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
                <div className="projects_list-wrapper">
                  <div role="list" className="projects_list">
                    {result.products.map((product) => (
                      <div role="listitem" className="projects_item" key={product.id}>
                        <div className="projects_image-wrapper">
                          {product.featuredImage ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              loading="lazy"
                              src={product.featuredImage.url}
                              alt={product.featuredImage.altText || product.title}
                              width={product.featuredImage.width}
                              height={product.featuredImage.height}
                              style={{ width: "100%", height: "100%", objectFit: "cover" }}
                            />
                          ) : null}
                        </div>
                        <h2 className="heading-style-h4">{product.title}</h2>
                        <p className="text-size-regular">
                          {product.availableForSale ? formatMoney(product.priceRange.minVariantPrice) : "Sold out"}
                        </p>
                        <div className="grid_button-wrapper">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={CORNER_CUTOUT} loading="lazy" alt="" className="grid_button-cutout" />
                          <div className="grid_button">
                            <Link href={`/store/${product.handle}`} className="button is-secondary w-button">
                              View
                            </Link>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
