"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import gsap from "gsap";
import { Draggable } from "gsap/Draggable";
import { formatPrice } from "@/lib/catalog";
import { useStore } from "@/components/StoreProvider";
import { CloseIcon, SearchIcon } from "@/components/Icons";

const INFO_CONTENT: Record<
  string,
  { eyebrow: string; title: string; paragraphs: string[] }
> = {
  escrow: {
    eyebrow: "CLIENT SERVICES · ESCROW TERMS",
    title: "Verified Escrow Protection",
    paragraphs: [
      "Funds for 1-of-1 Archive acquisitions remain held inside a 48–72 hour verification escrow window while our concierge confirms full email custody (OGE), recovery key rotation, and clean account standing.",
      "Once credential migration is confirmed by the acquirer, escrow clears and lifetime provenance protection activates automatically.",
    ],
  },
  handover: {
    eyebrow: "CLIENT SERVICES",
    title: "Credential Handover Protocol",
    paragraphs: [
      "Every 1-of-1 Gaming Archive undergoes a three-point ownership audit prior to listing. Upon acquisition, credentials—including original creation email (OGE) where specified—are transferred through a single-use encrypted vault link.",
      "Our concierge team remains on standby during your initial sign-in to verify two-factor authentication migration, recovery email reassignment, and region lock clearance.",
    ],
  },
  warranty: {
    eyebrow: "CLIENT SERVICES",
    title: "12-Month OTT Warranty",
    paragraphs: [
      "All private OTT & Cinema suites include a continuous 12-month uptime guarantee. Should any suite experience unexpected credential desynchronization or profile interruption, a fresh replacement is issued automatically.",
      "Warranty coverage activates at the moment of instant dispatch and is tied directly to your Vampire Mart acquisition ID.",
    ],
  },
  concierge: {
    eyebrow: "CLIENT SERVICES",
    title: "Contact Concierge",
    paragraphs: [
      "Dedicated vault specialists are available daily from 08:00 to 02:00 UTC for custom archive sourcing, bulk studio allocations, and white-glove escrow transfers.",
      "Direct desk: concierge@vampiremart.archive · Priority SLA under 15 minutes for active vault holders.",
    ],
  },
  terms: {
    eyebrow: "LEGAL & PROVENANCE",
    title: "Terms of Acquisition",
    paragraphs: [
      "All digital archives, legacy medals, and studio passes listed by Vampire Mart Digital Archive House are curated for private collector and personal entertainment use.",
      "This interface runs as a frontend showcase demonstration without a live payment backend; checkout actions generate local simulation receipts only.",
    ],
  },
  privacy: {
    eyebrow: "LEGAL & PROVENANCE",
    title: "Privacy Policy",
    paragraphs: [
      "Vampire Mart operates on a minimal-retention principle. Acquisition receipts and bag state in this UI preview remain solely inside your local browser session.",
      "Zero external tracking cookies or third-party telemetry brokers are attached to vault transactions.",
    ],
  },
  verification: {
    eyebrow: "LEGAL & PROVENANCE",
    title: "Seller Verification",
    paragraphs: [
      "Only verified archive curators with documented provenance ledgers are permitted to consign high-ELO vaults and legacy Steam collections into the Vampire Mart catalogue.",
      "Each lot carries an internal provenance hash verifying original registration era and clean account standing.",
    ],
  },
  disputes: {
    eyebrow: "ADMINISTRATION",
    title: "Escrow Disputes Desk",
    paragraphs: [
      "If any credential discrepancy occurs during the escrow window, submit your acquisition ID through the Escrow Disputes desk for an immediate concierge audit and full replacement or refund resolution.",
      "Dispute reviews are handled directly by senior archive curators within 2 hours.",
    ],
  },
};

export function Overlays() {
  const {
    products,
    cart,
    cartSubtotalUsd,
    currency,
    isBagOpen,
    setIsBagOpen,
    updateCartQty,
    removeFromCart,
    clearCart,
    addToCart,
    isSearchOpen,
    setIsSearchOpen,
    isAccountOpen,
    setIsAccountOpen,
    selectedProduct,
    setSelectedProduct,
    infoModalKey,
    setInfoModalKey,
    orders,
    refreshFromDatabase,
    stockNotice,
    setStockNotice,
    usdToInrRate,
  } = useStore();

  const [searchQuery, setSearchQuery] = useState("");
  const [checkoutEmail, setCheckoutEmail] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [creatingPayment, setCreatingPayment] = useState(false);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [pendingUpi, setPendingUpi] = useState<{
    orderId: string;
    famgatewayOrderId: string;
    amountInr: number;
    amountUsd: number;
    upiId?: string;
    qrUrl?: string;
    checkoutUrl?: string;
    upiIntent?: string;
    expiresAtIst?: string;
  } | null>(null);
  const [verifiedReceipt, setVerifiedReceipt] = useState<{
    orderId: string;
    famgatewayOrderId?: string;
    utr?: string;
    emailSent?: boolean;
    emailError?: string;
    discordNotified?: boolean;
  } | null>(null);
  const [verifyingNow, setVerifyingNow] = useState(false);
  const bagDrawerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!isBagOpen || !bagDrawerRef.current) return;
    gsap.registerPlugin(Draggable);

    const drawer = bagDrawerRef.current;
    const ctx = gsap.context(() => {
      gsap.fromTo(
        drawer,
        { x: 420, opacity: 0.6 },
        { x: 0, opacity: 1, duration: 0.42, ease: "power3.out" }
      );
    }, drawer);

    const [drag] = Draggable.create(drawer, {
      type: "x",
      bounds: { minX: 0, maxX: 480 },
      minimumMovement: 10,
      allowNativeTouchScrolling: true,
      onDragEnd() {
        if (this.x > 110) {
          gsap.to(drawer, {
            x: 480,
            opacity: 0,
            duration: 0.28,
            ease: "power2.in",
            onComplete: () => {
              setIsBagOpen(false);
            },
          });
        } else {
          gsap.to(drawer, { x: 0, duration: 0.35, ease: "power3.out" });
        }
      },
    });

    return () => {
      drag?.kill();
      ctx.revert();
    };
  }, [isBagOpen, setIsBagOpen]);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return products.slice(0, 6);
    return products.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.shortDesc.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
    );
  }, [products, searchQuery]);

  const verifyPaymentOrder = React.useCallback(
    async (orderId: string) => {
      setVerifyingNow(true);
      try {
        const res = await fetch(
          `/api/payments/famgateway/verify?orderId=${encodeURIComponent(orderId)}`,
          { cache: "no-store" }
        );
        const data = (await res.json()) as {
          paid?: boolean;
          status?: string;
          utr?: string;
          emailSent?: boolean;
          emailError?: string;
          discordNotified?: boolean;
          error?: string;
          order?: { famgatewayOrderId?: string };
        };

        if (data.paid) {
          setPendingUpi(null);
          setVerifiedReceipt({
            orderId,
            famgatewayOrderId: data.order?.famgatewayOrderId,
            utr: data.utr,
            emailSent: data.emailSent,
            emailError: data.emailError,
            discordNotified: data.discordNotified,
          });
          clearCart();
          await refreshFromDatabase();
        } else if (data.status === "EXPIRED" || data.status === "FAILED") {
          setPaymentError("UPI payment session expired or failed. Please try again.");
          setPendingUpi(null);
        }
      } catch {
        // retry on next interval
      } finally {
        setVerifyingNow(false);
      }
    },
    [clearCart, refreshFromDatabase]
  );

  // Auto-verify UPI payment every 4 seconds while payment session is pending
  useEffect(() => {
    if (!isBagOpen || !pendingUpi) return;
    const timer = window.setInterval(() => {
      void verifyPaymentOrder(pendingUpi.orderId);
    }, 4000);
    return () => window.clearInterval(timer);
  }, [isBagOpen, pendingUpi, verifyPaymentOrder]);

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0) return;

    setCreatingPayment(true);
    setPaymentError(null);
    setVerifiedReceipt(null);

    try {
      const res = await fetch("/api/payments/famgateway/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: checkoutEmail.trim(),
          customerName: customerName.trim() || undefined,
          customerPhone: customerPhone.trim() || undefined,
          items: cart,
        }),
      });
      const data = (await res.json()) as {
        orderId?: string;
        famgatewayOrderId?: string;
        amountInr?: number;
        amountUsd?: number;
        upiId?: string;
        qrUrl?: string;
        checkoutUrl?: string;
        upiIntent?: string;
        expiresAtIst?: string;
        error?: string;
      };

      if (!res.ok || !data.orderId || !data.famgatewayOrderId) {
        setPaymentError(data.error || "Unable to create FamGateway UPI order.");
        return;
      }

      setPendingUpi({
        orderId: data.orderId,
        famgatewayOrderId: data.famgatewayOrderId,
        amountInr: data.amountInr || 0,
        amountUsd: data.amountUsd || cartSubtotalUsd,
        upiId: data.upiId,
        qrUrl: data.qrUrl,
        checkoutUrl: data.checkoutUrl,
        upiIntent: data.upiIntent,
        expiresAtIst: data.expiresAtIst,
      });
    } catch {
      setPaymentError("Network error while creating FamGateway UPI order.");
    } finally {
      setCreatingPayment(false);
    }
  };

  return (
    <>
      {/* 1. Search Overlay */}
      {isSearchOpen && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] flex flex-col">
          <div className="bg-white border-b border-[#e5e5e3] w-full">
            <div className="max-w-[1440px] mx-auto px-6 md:px-10 py-6">
              <div className="flex items-center gap-4 border-b border-[#111111] pb-3">
                <SearchIcon size={17} className="text-[#111111]" />
                <input
                  type="text"
                  autoFocus
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="SEARCH ARCHIVES, GAMING VAULTS, OR 4K OTT SUITES..."
                  className="w-full text-xs tracking-[0.12em] uppercase text-[#111111] placeholder:text-[#999999] focus:outline-none bg-transparent"
                />
                <button
                  type="button"
                  onClick={() => setIsSearchOpen(false)}
                  className="p-1 text-[#111111] hover:opacity-60 cursor-pointer"
                  aria-label="Close search"
                >
                  <CloseIcon size={18} />
                </button>
              </div>

              <div className="mt-6">
                <p className="text-[10px] uppercase tracking-[0.18em] text-[#777777] mb-4">
                  {searchQuery.trim() ? `RESULTS (${searchResults.length})` : "FEATURED RELEASES"}
                </p>
                {searchResults.length === 0 ? (
                  <p className="text-xs text-[#666666] py-6">
                    No matching archives found for &ldquo;{searchQuery}&rdquo;.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 max-h-[55vh] overflow-y-auto pb-2">
                    {searchResults.map((item) => (
                      <Link
                        key={item.id}
                        href={`/product/${item.slug}`}
                        onClick={() => setIsSearchOpen(false)}
                        className="flex items-center gap-4 p-3 border border-[#ecece9] hover:border-[#111111] transition-colors text-left cursor-pointer"
                      >
                        <div className="relative w-14 h-16 shrink-0 bg-[#f5f4f1] overflow-hidden">
                          <Image
                            src={item.image}
                            alt={item.title}
                            fill
                            sizes="56px"
                            className="object-cover"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-[#111111] truncate">
                              {item.title}
                            </span>
                            <span className="text-xs font-medium text-[#111111] tabular-nums">
                              {formatPrice(item.priceUsd, currency, false, usdToInrRate)}
                            </span>
                          </div>
                          <p className="text-[10px] text-[#777777] mt-1 truncate">
                            {item.shortDesc}
                          </p>
                          <span className="inline-block mt-1.5 text-[9px] uppercase tracking-[0.16em] text-[#555555]">
                            {item.category}
                          </span>
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
          <div className="flex-1" onClick={() => setIsSearchOpen(false)} />
        </div>
      )}

      {/* 2. Shopping Bag Drawer */}
      {isBagOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-[2px]">
          <div className="flex-1" onClick={() => setIsBagOpen(false)} />
          <aside
            ref={bagDrawerRef}
            className="w-full max-w-md bg-white h-full flex flex-col border-l border-[#e5e5e3] will-change-transform"
          >
            <div className="px-6 py-5 border-b border-[#ecece9] flex items-center justify-between">
              <div>
                <p className="text-[9px] uppercase tracking-[0.2em] text-[#777777]">
                  VAMPIRE MART
                </p>
                <h2 className="font-editorial text-2xl font-normal text-[#111111]">
                  Acquisition Bag
                </h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsBagOpen(false);
                  setVerifiedReceipt(null);
                }}
                className="p-1.5 text-[#111111] hover:opacity-60 cursor-pointer"
                aria-label="Close bag"
              >
                <CloseIcon size={18} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-6 space-y-5">
              {stockNotice && (
                <div className="border border-[#932828]/50 bg-[#fdf8f8] px-4 py-3 flex items-center justify-between gap-3">
                  <span className="text-[11px] font-medium text-[#932828]">
                    {stockNotice}
                  </span>
                  <button
                    type="button"
                    onClick={() => setStockNotice(null)}
                    className="text-[9px] uppercase tracking-[0.16em] text-[#932828] underline cursor-pointer shrink-0"
                  >
                    DISMISS
                  </button>
                </div>
              )}

              {pendingUpi ? (
                <div className="border border-[#111111] p-5 bg-[#faf9f6] space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[9.5px] uppercase tracking-[0.18em] font-semibold text-[#932828]">
                      AUTO UPI PAYMENT &middot; FAMGATEWAY
                    </span>
                    <span className="font-mono text-[10px] text-[#666666]">
                      {pendingUpi.orderId}
                    </span>
                  </div>

                  <div>
                    <p className="font-editorial text-3xl text-[#111111]">
                      &#8377;{pendingUpi.amountInr.toLocaleString("en-IN")}
                    </p>
                    <p className="text-[11px] text-[#666666] mt-0.5">
                      FamGateway ID:{" "}
                      <code className="font-mono text-[#111111]">
                        {pendingUpi.famgatewayOrderId}
                      </code>
                    </p>
                    {pendingUpi.upiId && (
                      <p className="text-[11px] text-[#666666]">
                        UPI ID:{" "}
                        <code className="font-mono text-[#111111]">
                          {pendingUpi.upiId}
                        </code>
                      </p>
                    )}
                  </div>

                  {pendingUpi.qrUrl && (
                    <div className="bg-white border border-[#e5e5e3] p-4 flex justify-center">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={pendingUpi.qrUrl}
                        alt="FamGateway UPI QR Code"
                        className="w-48 h-48 object-contain"
                      />
                    </div>
                  )}

                  <div className="space-y-2">
                    {pendingUpi.upiIntent && (
                      <a
                        href={pendingUpi.upiIntent}
                        className="block w-full text-center bg-[#111111] text-white py-3 text-[10px] font-semibold uppercase tracking-[0.18em] hover:bg-[#2a2a2a]"
                      >
                        OPEN UPI APP
                      </a>
                    )}
                    {pendingUpi.checkoutUrl && (
                      <a
                        href={pendingUpi.checkoutUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="block w-full text-center bg-white border border-[#111111] text-[#111111] py-2.5 text-[10px] font-semibold uppercase tracking-[0.18em] hover:bg-[#f2f1ed]"
                      >
                        OPEN FAMGATEWAY CHECKOUT
                      </a>
                    )}
                  </div>

                  <div className="pt-2 border-t border-[#e5e5e3] flex items-center justify-between gap-3">
                    <span className="text-[10px] uppercase tracking-[0.14em] text-[#555555]">
                      {verifyingNow
                        ? "VERIFYING WITH FAMGATEWAY..."
                        : "AUTO-VERIFYING EVERY 4S..."}
                    </span>
                    <button
                      type="button"
                      disabled={verifyingNow}
                      onClick={() => void verifyPaymentOrder(pendingUpi.orderId)}
                      className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#111111] underline underline-offset-4 cursor-pointer"
                    >
                      VERIFY NOW
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setPendingUpi(null)}
                    className="text-[10px] uppercase tracking-[0.16em] text-[#777777] hover:text-[#111111] underline underline-offset-4 cursor-pointer"
                  >
                    CANCEL &amp; EDIT BAG
                  </button>
                </div>
              ) : verifiedReceipt && cart.length === 0 ? (
                <div className="border border-[#111111] p-5 bg-[#faf9f6] space-y-3">
                  <p className="text-[10px] uppercase tracking-[0.18em] text-[#111111] font-semibold">
                    PAYMENT VERIFIED &amp; SAVED IN MONGODB
                  </p>
                  <p className="font-editorial text-2xl text-[#111111]">
                    Order #{verifiedReceipt.orderId}
                  </p>
                  <div className="font-mono text-[11px] text-[#555555] space-y-1">
                    {verifiedReceipt.utr && <p>UTR: {verifiedReceipt.utr}</p>}
                    {verifiedReceipt.famgatewayOrderId && (
                      <p>FamGateway: {verifiedReceipt.famgatewayOrderId}</p>
                    )}
                    <p>
                      Credential Email:{" "}
                      {verifiedReceipt.emailSent
                        ? "Dispatched automatically"
                        : `Pending (${verifiedReceipt.emailError || "check SMTP settings"})`}
                    </p>
                    <p>
                      Discord Sales Alert:{" "}
                      {verifiedReceipt.discordNotified ? "Sent" : "Skipped"}
                    </p>
                  </div>
                  <p className="text-xs text-[#555555] leading-relaxed">
                    Purchased credentials have been removed from the active vault and emailed to your handover address.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setVerifiedReceipt(null);
                      setIsBagOpen(false);
                      setIsAccountOpen(true);
                    }}
                    className="mt-2 inline-block bg-[#111111] text-white px-5 py-2.5 text-[10px] uppercase tracking-[0.18em] cursor-pointer"
                  >
                    VIEW IN CLIENT PORTAL
                  </button>
                </div>
              ) : cart.length === 0 ? (
                <div className="py-16 text-center space-y-3">
                  <p className="font-editorial text-2xl text-[#111111]">
                    Your bag is empty
                  </p>
                  <p className="text-xs text-[#777777]">
                    Select a release from Gaming Archives or OTT &amp; Cinema to reserve it.
                  </p>
                </div>
              ) : (
                cart.map((item) => {
                  const product = products.find((p) => p.id === item.productId);
                  if (!product) return null;
                  const outOfStock = product.stock <= 0;
                  const exceedsStock = item.quantity > product.stock;
                  const atMaxStock = product.stock > 0 && item.quantity >= product.stock;
                  return (
                    <div
                      key={item.productId}
                      className="flex gap-4 pb-5 border-b border-[#ecece9]"
                    >
                      <div className="relative w-20 h-24 bg-[#f5f4f1] shrink-0 overflow-hidden border border-[#ecece9]">
                        <Image
                          src={product.image}
                          alt={product.title}
                          fill
                          sizes="80px"
                          className="object-cover"
                        />
                      </div>
                      <div className="flex-1 flex flex-col justify-between min-w-0">
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <h3 className="text-xs font-semibold text-[#111111] truncate">
                              {product.title}
                            </h3>
                            <span className="text-xs font-medium text-[#111111] tabular-nums">
                              {formatPrice(product.priceUsd * item.quantity, currency, false, usdToInrRate)}
                            </span>
                          </div>
                          <p className="text-[11px] text-[#777777] mt-0.5 truncate">
                            {product.shortDesc}
                          </p>
                          {(outOfStock || exceedsStock || atMaxStock) && (
                            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#932828] mt-1">
                              {outOfStock
                                ? "NO STOCK AVAILABLE"
                                : exceedsStock
                                  ? `NO STOCK — ONLY ${product.stock} AVAILABLE`
                                  : `MAX STOCK (${product.stock} AVAILABLE)`}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center justify-between mt-3">
                          <div className="inline-flex items-center border border-[#dcdcd8]">
                            <button
                              type="button"
                              onClick={() => updateCartQty(item.productId, item.quantity - 1)}
                              className="w-7 h-7 text-xs text-[#111111] hover:bg-[#f5f4f1] cursor-pointer"
                              aria-label="Decrease quantity"
                            >
                              -
                            </button>
                            <span className="w-7 text-center text-[11px] tabular-nums">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() => updateCartQty(item.productId, item.quantity + 1)}
                              className={`w-7 h-7 text-xs cursor-pointer ${
                                outOfStock || atMaxStock
                                  ? "text-[#aaaaaa] bg-[#faf9f6]"
                                  : "text-[#111111] hover:bg-[#f5f4f1]"
                              }`}
                              aria-label="Increase quantity"
                            >
                              +
                            </button>
                          </div>

                          <button
                            type="button"
                            onClick={() => removeFromCart(item.productId)}
                            className="text-[10px] uppercase tracking-[0.16em] text-[#777777] hover:text-[#111111] underline underline-offset-4 cursor-pointer"
                          >
                            REMOVE
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {cart.length > 0 && !pendingUpi && (
              <form
                onSubmit={(e) => void handleCheckout(e)}
                className="border-t border-[#e5e5e3] px-6 py-5 bg-[#faf9f6] space-y-3.5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[10px] uppercase tracking-[0.18em] text-[#666666]">
                    SUBTOTAL
                  </span>
                  <span className="text-sm font-semibold text-[#111111] tabular-nums">
                    {formatPrice(cartSubtotalUsd, currency, false, usdToInrRate)}
                  </span>
                </div>

                <div>
                  <label className="block text-[9px] uppercase tracking-[0.18em] text-[#666666] mb-1">
                    CREDENTIAL DELIVERY EMAIL
                  </label>
                  <input
                    type="email"
                    required
                    placeholder="you@domain.com"
                    value={checkoutEmail}
                    onChange={(e) => setCheckoutEmail(e.target.value)}
                    className="w-full border border-[#d6d6d2] bg-white px-3 py-2 text-xs text-[#111111] focus:outline-none focus:border-[#111111]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[9px] uppercase tracking-[0.18em] text-[#666666] mb-1">
                      NAME (OPTIONAL)
                    </label>
                    <input
                      type="text"
                      placeholder="Collector"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      className="w-full border border-[#d6d6d2] bg-white px-3 py-2 text-xs text-[#111111] focus:outline-none focus:border-[#111111]"
                    />
                  </div>
                  <div>
                    <label className="block text-[9px] uppercase tracking-[0.18em] text-[#666666] mb-1">
                      PHONE (OPTIONAL)
                    </label>
                    <input
                      type="tel"
                      placeholder="9876543210"
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      className="w-full border border-[#d6d6d2] bg-white px-3 py-2 text-xs text-[#111111] focus:outline-none focus:border-[#111111]"
                    />
                  </div>
                </div>

                {paymentError && (
                  <p className="text-[11px] text-[#932828] bg-white border border-[#932828]/40 px-3 py-2">
                    {paymentError}
                  </p>
                )}

                {(() => {
                  const hasStockIssue = cart.some((c) => {
                    const p = products.find((x) => x.id === c.productId);
                    return !p || p.stock <= 0 || c.quantity > p.stock;
                  });
                  return (
                    <button
                      type="submit"
                      disabled={creatingPayment || hasStockIssue}
                      className={`w-full py-3.5 text-[10px] font-semibold uppercase tracking-[0.2em] transition-colors ${
                        hasStockIssue
                          ? "bg-[#932828] text-white cursor-not-allowed"
                          : "bg-[#111111] text-white hover:bg-[#2a2a2a] disabled:opacity-50 cursor-pointer"
                      }`}
                    >
                      {hasStockIssue
                        ? "NO STOCK — REMOVE UNAVAILABLE ITEMS"
                        : creatingPayment
                          ? "GENERATING AUTO UPI..."
                          : "PAY VIA AUTO UPI (FAMGATEWAY)"}
                    </button>
                  );
                })()}
              </form>
            )}
          </aside>
        </div>
      )}

      {/* 3. Product Quick-View / Detail Modal */}
      {selectedProduct && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-4 sm:p-6">
          <div className="bg-white w-full max-w-3xl border border-[#e5e5e3] grid grid-cols-1 md:grid-cols-2 overflow-hidden max-h-[90vh]">
            <div className="relative aspect-[3/4] bg-[#f5f4f1] min-h-[280px]">
              <Image
                src={selectedProduct.image}
                alt={selectedProduct.title}
                fill
                sizes="(max-width: 768px) 100vw, 380px"
                className="object-cover"
              />
              {selectedProduct.badge && (
                <span
                  className={`absolute top-3 left-3 px-2.5 py-1 text-[9px] font-semibold uppercase tracking-[0.16em] ${
                    selectedProduct.badge === "1 OF 1 ARCHIVE"
                      ? "bg-[#111111] text-white"
                      : "bg-white text-[#111111]"
                  }`}
                >
                  {selectedProduct.badge}
                </span>
              )}
            </div>

            <div className="p-6 sm:p-8 flex flex-col justify-between overflow-y-auto">
              <div>
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-[9px] uppercase tracking-[0.2em] text-[#777777]">
                      {selectedProduct.category} ARCHIVE
                    </p>
                    <h2 className="font-editorial text-3xl font-normal text-[#111111] mt-1">
                      {selectedProduct.title}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedProduct(null)}
                    className="p-1 text-[#111111] hover:opacity-60 cursor-pointer"
                    aria-label="Close product modal"
                  >
                    <CloseIcon size={18} />
                  </button>
                </div>

                <p className="text-lg font-medium text-[#111111] mt-3 tabular-nums">
                  {formatPrice(selectedProduct.priceUsd, currency, false, usdToInrRate)}
                </p>

                <p className="text-xs text-[#555555] mt-2 leading-relaxed">
                  {selectedProduct.shortDesc}
                </p>

                <div className="mt-6 pt-5 border-t border-[#ecece9] space-y-3 text-xs">
                  <div>
                    <span className="block text-[9px] uppercase tracking-[0.18em] text-[#888888]">
                      PROVENANCE
                    </span>
                    <span className="text-[#111111]">{selectedProduct.provenance}</span>
                  </div>
                  <div>
                    <span className="block text-[9px] uppercase tracking-[0.18em] text-[#888888]">
                      DELIVERY PROTOCOL
                    </span>
                    <span className="text-[#111111]">{selectedProduct.deliveryMethod}</span>
                  </div>
                  <div>
                    <span className="block text-[9px] uppercase tracking-[0.18em] text-[#888888]">
                      WARRANTY
                    </span>
                    <span className="text-[#111111]">{selectedProduct.warranty}</span>
                  </div>
                </div>

                <ul className="mt-5 pt-4 border-t border-[#ecece9] space-y-1.5">
                  {selectedProduct.specs.map((spec, idx) => (
                    <li
                      key={idx}
                      className="text-[11px] text-[#555555] flex items-start gap-2"
                    >
                      <span className="text-[#111111]">—</span>
                      <span>{spec}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-7 pt-4 border-t border-[#ecece9] flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    addToCart(selectedProduct.id, 1);
                    setSelectedProduct(null);
                    setIsBagOpen(true);
                  }}
                  className="flex-1 bg-[#111111] text-white py-3.5 text-[10px] font-semibold uppercase tracking-[0.2em] hover:bg-[#2a2a2a] transition-colors cursor-pointer"
                >
                  ADD TO BAG
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 4. Client Account / Vault Ledger Modal */}
      {isAccountOpen && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-xl border border-[#e5e5e3] p-6 sm:p-8 max-h-[85vh] overflow-y-auto">
            <div className="flex items-start justify-between border-b border-[#ecece9] pb-4">
              <div>
                <p className="text-[9px] uppercase tracking-[0.2em] text-[#777777]">
                  CLIENT PORTAL
                </p>
                <h2 className="font-editorial text-3xl text-[#111111] mt-0.5">
                  Vault Ledger
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setIsAccountOpen(false)}
                className="p-1 text-[#111111] hover:opacity-60 cursor-pointer"
                aria-label="Close client portal"
              >
                <CloseIcon size={18} />
              </button>
            </div>

            <div className="mt-5 space-y-4">
              <div className="bg-[#faf9f6] border border-[#ecece9] p-4 flex items-center justify-between">
                <div>
                  <p className="text-[9px] uppercase tracking-[0.18em] text-[#777777]">
                    VERIFIED MEMBER
                  </p>
                  <p className="text-xs font-medium text-[#111111] mt-1">
                    archive.member@vampiremart.house
                  </p>
                </div>
                <span className="px-2.5 py-1 bg-[#111111] text-white text-[9px] uppercase tracking-[0.16em]">
                  TIER I VAULT
                </span>
              </div>

              <div>
                <h3 className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#111111] mb-3">
                  ACQUISITION HISTORY ({orders.length})
                </h3>
                <div className="space-y-3">
                  {orders.map((ord) => (
                    <div
                      key={ord.id}
                      className="border border-[#ecece9] p-4 text-xs space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-[11px] font-medium text-[#111111]">
                          {ord.id}
                        </span>
                        <span className="text-[9px] uppercase tracking-[0.16em] px-2 py-0.5 border border-[#111111] text-[#111111]">
                          {ord.status}
                        </span>
                      </div>
                      <div className="text-[11px] text-[#666666]">
                        {ord.items
                          .map((i) => `${i.title} ×${i.quantity}`)
                          .join(", ")}
                      </div>
                      <div className="flex items-center justify-between pt-1 text-[11px] text-[#777777]">
                        <span>{ord.date}</span>
                        <span className="font-medium text-[#111111] tabular-nums">
                          {formatPrice(ord.totalUsd, currency, false, usdToInrRate)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 5. Editorial Info Modal */}
      {infoModalKey && INFO_CONTENT[infoModalKey] && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-lg border border-[#e5e5e3] p-6 sm:p-8">
            <div className="flex items-start justify-between border-b border-[#ecece9] pb-4">
              <div>
                <p className="text-[9px] uppercase tracking-[0.2em] text-[#777777]">
                  {INFO_CONTENT[infoModalKey].eyebrow}
                </p>
                <h2 className="font-editorial text-3xl text-[#111111] mt-1">
                  {INFO_CONTENT[infoModalKey].title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setInfoModalKey(null)}
                className="p-1 text-[#111111] hover:opacity-60 cursor-pointer"
                aria-label="Close modal"
              >
                <CloseIcon size={18} />
              </button>
            </div>
            <div className="mt-5 space-y-4">
              {INFO_CONTENT[infoModalKey].paragraphs.map((p, idx) => (
                <p key={idx} className="text-xs text-[#555555] leading-relaxed">
                  {p}
                </p>
              ))}
            </div>
            <div className="mt-6 pt-4 border-t border-[#ecece9] flex justify-end">
              <button
                type="button"
                onClick={() => setInfoModalKey(null)}
                className="bg-[#111111] text-white px-6 py-2.5 text-[10px] uppercase tracking-[0.18em] cursor-pointer"
              >
                CLOSE
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
