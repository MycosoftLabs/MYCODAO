"use client";

import { useState } from "react";

export default function AddToCartButton({ variantId, isAvailable }) {
  const [isLoading, setIsLoading] = useState(false);
  const [hasError, setHasError] = useState(false);

  async function handleClick() {
    setIsLoading(true);
    setHasError(false);
    try {
      const response = await fetch("/api/store/cart", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ merchandiseId: variantId, quantity: 1 }),
      });
      const json = await response.json();
      if (!response.ok || !json.checkoutUrl) throw new Error("cart failed");
      window.location.assign(json.checkoutUrl);
    } catch {
      setHasError(true);
      setIsLoading(false);
    }
  }

  return (
    <div>
      <button
        type="button"
        disabled={!isAvailable || isLoading}
        onClick={handleClick}
        className="inline-flex min-h-[48px] w-full items-center justify-center rounded-full bg-myco-ink px-8 text-base font-medium text-myco-light hover:bg-myco-red disabled:cursor-not-allowed disabled:opacity-50 md:w-auto"
      >
        {!isAvailable ? "Sold out" : isLoading ? "Opening checkout…" : "Buy now"}
      </button>
      {hasError ? (
        <p role="alert" className="mt-2 text-sm text-myco-red">
          Checkout is unavailable right now. Please try again shortly.
        </p>
      ) : null}
    </div>
  );
}
