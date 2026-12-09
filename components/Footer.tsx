"use client";

import React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useStore } from "@/components/StoreProvider";

interface FooterProps {
  onSelectArchiveItem?: (category: "GAMING" | "OTT") => void;
}

export function Footer({ onSelectArchiveItem }: FooterProps) {
  const { setInfoModalKey, setIsContactOpen, contactDiscordUrl, contactEmail } = useStore();
  const pathname = usePathname();
  const router = useRouter();

  const handleArchiveClick = (category: "GAMING" | "OTT") => {
    if (pathname !== "/") {
      router.push(`/?category=${category}#catalogue`);
      return;
    }
    if (onSelectArchiveItem) {
      onSelectArchiveItem(category);
    }
    const el = document.getElementById("catalogue");
    if (el) el.scrollIntoView({ behavior: "smooth" });
  };

  const linkClass =
    "block text-left text-[11px] text-[#666666] hover:text-[#111111] transition-colors cursor-pointer leading-relaxed";

  return (
    <footer className="mt-auto bg-white border-t border-[#e6e6e3]">
      <div className="max-w-[1440px] mx-auto px-6 md:px-10 pt-14 pb-12">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-10 md:gap-8">
          <div>
            <h2 className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#111111] mb-4">
              CLIENT SERVICES
            </h2>
            <ul className="space-y-2">
              <li>
                <button
                  type="button"
                  onClick={() => setInfoModalKey("escrow")}
                  className={linkClass}
                >
                  Escrow Protection
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => setInfoModalKey("handover")}
                  className={linkClass}
                >
                  Credential Handover
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => setInfoModalKey("warranty")}
                  className={linkClass}
                >
                  12-Month OTT Warranty
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => setIsContactOpen(true)}
                  className={linkClass}
                >
                  Contact Us
                </button>
              </li>
            </ul>
          </div>

          <div>
            <h2 className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#111111] mb-4">
              THE ARCHIVE
            </h2>
            <ul className="space-y-2">
              <li>
                <button
                  type="button"
                  onClick={() => handleArchiveClick("GAMING")}
                  className={linkClass}
                >
                  Valorant Radiant
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => handleArchiveClick("GAMING")}
                  className={linkClass}
                >
                  CS2 Legacy Medals
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => handleArchiveClick("OTT")}
                  className={linkClass}
                >
                  4K UHD Streaming
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => handleArchiveClick("GAMING")}
                  className={linkClass}
                >
                  Founder Steam Vaults
                </button>
              </li>
            </ul>
          </div>

          <div>
            <h2 className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#111111] mb-4">
              LEGAL &amp; PROVENANCE
            </h2>
            <ul className="space-y-2">
              <li>
                <button
                  type="button"
                  onClick={() => setInfoModalKey("terms")}
                  className={linkClass}
                >
                  Terms of Acquisition
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => setInfoModalKey("privacy")}
                  className={linkClass}
                >
                  Privacy Policy
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => setInfoModalKey("verification")}
                  className={linkClass}
                >
                  Seller Verification
                </button>
              </li>
            </ul>
          </div>

          <div>
            <h2 className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#111111] mb-4">
              CONTACT &amp; SUPPORT
            </h2>
            <ul className="space-y-2">
              <li>
                <Link href="/products" className={linkClass}>
                  Complete Archive
                </Link>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => setInfoModalKey("disputes")}
                  className={linkClass}
                >
                  Escrow Disputes
                </button>
              </li>
              <li>
                {contactDiscordUrl ? (
                  <a
                    href={contactDiscordUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={linkClass}
                  >
                    Discord: Join Server
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() => setIsContactOpen(true)}
                    className={linkClass}
                  >
                    Discord: Not configured
                  </button>
                )}
              </li>
              <li>
                {contactEmail ? (
                  <a href={`mailto:${contactEmail}`} className={linkClass}>
                    Email: {contactEmail}
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() => setIsContactOpen(true)}
                    className={linkClass}
                  >
                    Email: Not configured
                  </button>
                )}
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-14 pt-6 border-t border-[#ecece9] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <span className="font-editorial text-[12px] font-medium uppercase tracking-[0.22em] text-[#111111]">
            VAMPIRE MART
          </span>
          <p className="text-[10px] text-[#7a7a7a] tracking-[0.02em]">
            &copy; 2026 <strong className="font-semibold text-[#111111]">Vampire Mart</strong> Digital Archive House. All rights reserved.
          </p>
        </div>
      </div>
    </footer>
  );
}
