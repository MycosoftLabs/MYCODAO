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
        className="button is-large w-button"
        style={!isAvailable || isLoading ? { cursor: "not-allowed", opacity: 0.6 } : undefined}
      >
        {!isAvailable ? "Sold out" : isLoading ? "Opening checkout…" : "Buy now"}
      </button>
      {hasError ? (
        <div role="alert" className="form_message-error">
          <div>Checkout is unavailable right now. Please try again shortly.</div>
        </div>
      ) : null}
    </div>
  );
}
