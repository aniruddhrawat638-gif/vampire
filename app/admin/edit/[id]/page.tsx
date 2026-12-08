"use client";

import React, { Suspense } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useStore } from "@/components/StoreProvider";
import { AdminAccountForm } from "@/components/AdminAccountForm";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";

function EditAccountInner() {
  const params = useParams<{ id: string }>();
  const { allProductsIncludingDrafts } = useStore();

  const product = allProductsIncludingDrafts.find((p) => p.id === params.id);

  if (!product) {
    return (
      <div className="min-h-screen flex flex-col bg-white text-[#111111]">
        <Header activeNav="ADMIN" showAnnouncementBar />
        <main className="flex-1 max-w-[1440px] w-full mx-auto px-6 md:px-10 py-20 text-center space-y-4">
          <h1 className="font-editorial text-3xl text-[#111111]">
            Archive lot not found
          </h1>
          <Link
            href="/admin"
            className="inline-block bg-[#111111] text-white px-6 py-3 text-[10px] uppercase tracking-[0.18em]"
          >
            RETURN TO ADMIN CONSOLE
          </Link>
        </main>
        <Footer />
      </div>
    );
  }

  return <AdminAccountForm mode="edit" existingProduct={product} />;
}

export default function EditAccountPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-white" />}>
      <EditAccountInner />
    </Suspense>
  );
}
