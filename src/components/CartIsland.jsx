import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  formatAmount,
  formatPrice,
  MAX_QUANTITY,
  MIN_QUANTITY,
} from "../lib/commerce-config";
import {
  loadCart,
  saveCart,
  calculateTotals,
} from "../scripts/cart/cart-storage";
import { trackEvent } from "../scripts/analytics.js";
import { handleCheckout } from "../scripts/cart/checkout.js";
import { getStripePrices } from "../lib/stripe-client.ts";
import "../styles/global.css";

const STATUS_TTL_MS = 15 * 60 * 1000;

function statusNote(state) {
  if (state === "unavailable")
    return "Currently unavailable and excluded from checkout.";
  if (state === "inactive" || state === "not_found")
    return "No longer available and excluded from checkout.";
  return "";
}

export default function CartIsland({
  fallbackImage = "",
  checkoutDisabled = false,
}) {
  const [cart, setCart] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [statuses, setStatuses] = useState({});
  const [checking, setChecking] = useState(true);
  const [notice, setNotice] = useState("");
  const cartRef = useRef(cart);
  const lastCheckRef = useRef(0);
  const hasStatusesRef = useRef(false);

  useEffect(() => {
    cartRef.current = cart;
  }, [cart]);

  useEffect(() => {
    setCart(loadCart());
    setLoaded(true);
  }, []);

  async function fetchStatuses(items) {
    if (!items.length) return {};
    const ids = [...new Set(items.map((i) => i.productId).filter(Boolean))];
    return await getStripePrices(ids);
  }

  const idsKey = useMemo(
    () =>
      [...new Set(cart.map((i) => i.productId).filter(Boolean))]
        .sort()
        .join(","),
    [cart],
  );

  useEffect(() => {
    let cancelled = false;
    async function run() {
      const items = cartRef.current;
      if (!idsKey) {
        setStatuses({});
        setChecking(false);
        hasStatusesRef.current = false;
        lastCheckRef.current = 0;
        return;
      }
      if (!hasStatusesRef.current) setChecking(true);
      try {
        const res = await fetchStatuses(items);
        if (!cancelled) {
          setStatuses(res || {});
          hasStatusesRef.current = true;
          lastCheckRef.current = Date.now();
        }
      } catch (err) {
        console.error("Cart status check failed:", err);
        if (!cancelled && !hasStatusesRef.current) setStatuses({});
      } finally {
        if (!cancelled) setChecking(false);
      }
    }
    run();
    return () => {
      cancelled = true;
    };
  }, [idsKey]);

  useEffect(() => {
    async function onVisibilityChange() {
      if (document.visibilityState !== "visible") return;
      const items = cartRef.current;
      if (!items.length) return;
      if (Date.now() - lastCheckRef.current < STATUS_TTL_MS) return;
      try {
        const res = await fetchStatuses(items);
        setStatuses(res || {});
        hasStatusesRef.current = true;
        lastCheckRef.current = Date.now();
      } catch (err) {
        console.error("Cart status recheck failed:", err);
      }
    }
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () =>
      document.removeEventListener("visibilitychange", onVisibilityChange);
  }, [idsKey]);

  function updateQuantity(idx, delta) {
    const newCart = [...cart];
    const current = Math.round(Number(newCart[idx].quantity)) || MIN_QUANTITY;
    newCart[idx].quantity = Math.max(
      MIN_QUANTITY,
      Math.min(current + delta, MAX_QUANTITY),
    );
    setCart(newCart);
    saveCart(newCart);
  }

  function removeItem(idx) {
    const newCart = cart.filter((_, i) => i !== idx);
    setCart(newCart);
    saveCart(newCart);
  }

  const enriched = useMemo(
    () =>
      cart.map((item) => {
        const status = statuses[item.productId] || { state: "not_found" };
        const purchasable = status.state === "available";
        const price =
          purchasable && status.amount != null
            ? status.amount
            : item.price || 0;
        return { item, status, purchasable, price };
      }),
    [cart, statuses],
  );

  const purchasableItems = enriched.filter((e) => e.purchasable);
  const { price: finalPrice } = calculateTotals(
    purchasableItems.map(({ item, price }) => ({ ...item, price })),
  );

  async function onCheckout() {
    if (checkoutDisabled) return;
    setNotice("");
    setChecking(true);
    try {
      const fresh = await fetchStatuses(cart);
      setStatuses(fresh || {});
      const available = cart.filter(
        (item) => fresh?.[item.productId]?.state === "available",
      );

      if (!available.length) {
        setNotice("None of the items in your cart are currently available.");
        return;
      }

      trackEvent("checkout-started", { items: available.length });
      const result = await handleCheckout(available);
      if (!result.ok) {
        setNotice(
          result.skipped?.length
            ? "Some items were removed from checkout because they are no longer available."
            : result.error || "Unable to start checkout. Please try again.",
        );
        return;
      }

      if (result.skipped?.length) {
        setNotice(
          "Some items were removed from checkout because they are no longer available.",
        );
      }
    } catch (err) {
      console.error("Checkout status check failed:", err);
      setNotice("Unable to check availability. Please try again.");
    } finally {
      setChecking(false);
    }
  }

  if (!loaded) {
    return (
      <div className="container empty-cart" aria-busy="true">
        <h4>Loading your cart...</h4>
      </div>
    );
  }

  if (!cart.length) {
    const emptyMessages = [
      "Your cart is empty!",
      "Your cart is feeling a little lonely ✦",
      "Nothing here yet — your next treasure awaits ✦",
    ];
    const emptyMessage =
      emptyMessages[Math.floor(Math.random() * emptyMessages.length)];
    return (
      <div className="container empty-cart">
        <h4>{emptyMessage}</h4>
        <div className="button-group">
          <a href="/shop" className="button button-primary">
            <span className="button-label">Keep Shopping</span>
          </a>
        </div>
      </div>
    );
  }

  const allUnavailable =
    !checking && cart.length > 0 && purchasableItems.length === 0;
  const displayNotice =
    notice ||
    (allUnavailable
      ? "None of the items in your cart are currently available."
      : "");

  return (
    <>
      <div className="container">
        <div className="cart-products-grid cart-titles">
          <div>Product</div>
          <div>Quantity</div>
          <div>Total</div>
        </div>

        {enriched.map(({ item, status, purchasable, price }, idx) => (
          <div
            className={`cart-products-grid ${purchasable ? "" : "cart-item-unavailable"}`}
            key={item.productId}
          >
            <div className="cart-product-info">
              <a
                href={`/products/${item.productUrl}`}
                className="cart-product-link img-skeleton"
              >
                <img
                  className="cart-product-thumbnail"
                  src={item.image || fallbackImage}
                  alt={item.name}
                  loading="lazy"
                  data-fallback={fallbackImage || undefined}
                  data-img-fade
                />
              </a>
              <div className="cart-product-details">
                <p className="cart-item-name text-caps">{item.name}</p>
                <p className="cart-item-price">
                  {checking
                    ? "Checking availability..."
                    : `${formatAmount(price)} each`}
                </p>
                {!checking && !purchasable && (
                  <p className="cart-item-note">{statusNote(status.state)}</p>
                )}
              </div>
            </div>
            <div className="cart-product-quantity">
              <div className="quantity-controls">
                <button
                  className="quantity-btn"
                  aria-label="Decrease quantity"
                  onClick={() => updateQuantity(idx, -1)}
                  disabled={!purchasable || item.quantity <= MIN_QUANTITY}
                >
                  −
                </button>
                <span className="quantity">{item.quantity}</span>
                <button
                  className="quantity-btn"
                  aria-label="Increase quantity"
                  onClick={() => updateQuantity(idx, 1)}
                  disabled={!purchasable || item.quantity >= MAX_QUANTITY}
                >
                  +
                </button>
              </div>
              <button
                className="delete-btn"
                aria-label={`Remove ${item.name || "item"}`}
                onClick={() => removeItem(idx)}
              >
                <i className="fa fa-trash" aria-hidden="true"></i>
              </button>
            </div>
            <div className="cart-product-total-price">
              <p>{purchasable ? formatAmount(price * item.quantity) : "—"}</p>
            </div>
          </div>
        ))}

        <div className="all-products-total-price">
          <p className="cart-subtotal text-caps">
            Subtotal {formatPrice(finalPrice)}
          </p>
          {displayNotice && (
            <p className="disclaimer text-caps">{displayNotice}</p>
          )}
          <p className="disclaimer text-caps">
            Taxes and shipping calculated at checkout
          </p>
        </div>

        <div className="button-group cart-actions">
          <a
            href="/shop"
            className="button button-secondary cart-action-keep-shopping"
          >
            <span className="button-label">Keep Shopping</span>
          </a>

          <button
            className="button button-primary cart-action-checkout"
            onClick={onCheckout}
            id="proceed-to-payment"
            disabled={
              checkoutDisabled || checking || purchasableItems.length === 0
            }
          >
            <span className="button-label">
              {checkoutDisabled
                ? "Checkout Coming Soon"
                : !checking && purchasableItems.length === 0
                  ? "No Available Items"
                  : "Checkout"}
            </span>
          </button>
        </div>
      </div>
    </>
  );
}
