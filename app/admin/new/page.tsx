"use client";

import React, { Suspense } from "react";
import { AdminAccountForm } from "@/components/AdminAccountForm";

export default function NewAccountVaultPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-white" />}>
      <AdminAccountForm mode="create" />
    </Suspense>
  );
}
