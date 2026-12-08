import React, { Suspense } from "react";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { connection } from "next/server";
import {
  ensureOperatorSeed,
  getAdminPortalSlug,
  getAuthenticatedOperator,
  getTurnstileConfig,
} from "@/lib/admin-auth";
import { getDatabaseIfAvailable } from "@/lib/mongodb";
import { OperatorLoginView } from "@/components/OperatorLoginView";

async function LoginLoader() {
  await connection();
  const headerList = await headers();
  const portalBasePath =
    headerList.get("x-vmp-portal-base") || `/${getAdminPortalSlug()}`;

  const auth = await getAuthenticatedOperator();
  if (auth) {
    redirect(portalBasePath);
  }

  const { db } = await getDatabaseIfAvailable();
  const turnstile = await getTurnstileConfig(db);
  const op = await ensureOperatorSeed(db);

  return (
    <OperatorLoginView
      portalBasePath={portalBasePath}
      turnstileSiteKey={turnstile.siteKey}
      turnstileEnabled={Boolean(turnstile.siteKey && turnstile.secretKey)}
      totpRequired={Boolean(op.totpEnabled)}
    />
  );
}

export default function OperatorLoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#f6f5f2]" />}>
      <LoginLoader />
    </Suspense>
  );
}
