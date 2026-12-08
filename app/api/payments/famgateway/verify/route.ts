import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { connection } from "next/server";
import { getDatabaseIfAvailable } from "@/lib/mongodb";
import { getAuthenticatedOperator } from "@/lib/admin-auth";
import { loadAdminSettings } from "@/lib/settings";
import { checkFamGatewayStatus } from "@/lib/famgateway";
import {
  decryptOrderCredentials,
  fulfillVerifiedOrder,
  sanitizeOrderForClient,
  StoredOrderDoc,
} from "@/lib/fulfillment";

function isAuthorizedReceiptToken(
  providedToken: string,
  expectedToken?: string
): boolean {
  if (!providedToken || !expectedToken) return false;
  const a = Buffer.from(providedToken, "utf8");
  const b = Buffer.from(expectedToken, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function buildFulfilledResponse(
  order: StoredOrderDoc,
  providedToken: string,
  isAdminOperator = false
) {
  const authorized =
    isAdminOperator || isAuthorizedReceiptToken(providedToken, order.receiptToken);
  const credentials = authorized ? decryptOrderCredentials(order) : [];

  return {
    paid: true,
    status: "SUCCESS",
    orderId: order.id,
    famgatewayOrderId: order.famgatewayOrderId,
    utr: order.utr,
    emailSent: order.emailSent,
    emailError: order.emailError,
    discordNotified: order.discordNotified,
    discordError: order.discordError,
    dispatchedCount: order.dispatchedCount ?? credentials.length,
    credentialsAuthorized: authorized,
    credentials,
    order: sanitizeOrderForClient(order),
  };
}

export async function GET(req: NextRequest) {
  await connection();
  const orderId = (req.nextUrl.searchParams.get("orderId") || "").trim();
  const token = (req.nextUrl.searchParams.get("token") || "").trim();
  const forceCheck = req.nextUrl.searchParams.get("forceCheck") === "1";

  if (!orderId) {
    return NextResponse.json(
      { error: "orderId query parameter is required." },
      { status: 400 }
    );
  }

  const { db, error } = await getDatabaseIfAvailable();
  if (!db) {
    return NextResponse.json(
      { error: `MongoDB unavailable: ${error}` },
      { status: 503 }
    );
  }

  const order = await db
    .collection<StoredOrderDoc>("orders")
    .findOne(
      { $or: [{ id: orderId }, { famgatewayOrderId: orderId }] },
      { projection: { _id: 0 } }
    );

  if (!order) {
    return NextResponse.json({ error: "Order not found." }, { status: 404 });
  }

  if (order.fulfillmentState === "FULFILLED") {
    const adminAuth = token ? null : await getAuthenticatedOperator();
    return NextResponse.json(
      buildFulfilledResponse(order, token, Boolean(adminAuth))
    );
  }

  const sessionExpiresMs = order.expiresAt
    ? Date.parse(order.expiresAt)
    : Date.parse(order.createdAt) + 5 * 60 * 1000;
  const isLocallyExpired =
    Number.isFinite(sessionExpiresMs) && Date.now() > sessionExpiresMs;

  if (order.status === "EXPIRED" && !forceCheck) {
    return NextResponse.json({
      paid: false,
      status: "EXPIRED",
      expired: true,
      expiresAt: order.expiresAt || new Date(sessionExpiresMs).toISOString(),
      order: sanitizeOrderForClient(order),
    });
  }

  if (!order.famgatewayOrderId) {
    return NextResponse.json({
      paid: false,
      status: isLocallyExpired ? "EXPIRED" : "PENDING",
      expired: isLocallyExpired,
      expiresAt: order.expiresAt,
      order: sanitizeOrderForClient(order),
    });
  }

  const settings = await loadAdminSettings(db);

  try {
    const fgStatus = await checkFamGatewayStatus({
      settings,
      famgatewayOrderId: order.famgatewayOrderId,
    });

    if (fgStatus.orderStatus === "SUCCESS") {
      const fulfilled = await fulfillVerifiedOrder({
        db,
        orderId: order.id,
        utr: fgStatus.utr,
        paidAt: fgStatus.paidAt,
      });

      if (fulfilled) {
        const adminAuth = token ? null : await getAuthenticatedOperator();
        return NextResponse.json(
          buildFulfilledResponse(fulfilled, token, Boolean(adminAuth))
        );
      }
    }

    if (
      fgStatus.orderStatus === "EXPIRED" ||
      fgStatus.orderStatus === "FAILED" ||
      isLocallyExpired
    ) {
      const expiredStatus =
        fgStatus.orderStatus === "FAILED" && !isLocallyExpired
          ? "FAILED"
          : "EXPIRED";
      await db
        .collection("orders")
        .updateOne({ id: order.id }, { $set: { status: "EXPIRED" } });

      return NextResponse.json({
        paid: false,
        status: expiredStatus,
        expired: true,
        expiresAt: order.expiresAt || new Date(sessionExpiresMs).toISOString(),
        order: sanitizeOrderForClient({ ...order, status: "EXPIRED" }),
      });
    }

    return NextResponse.json({
      paid: false,
      status: fgStatus.orderStatus,
      expired: false,
      expiresAt: order.expiresAt || new Date(sessionExpiresMs).toISOString(),
      order: sanitizeOrderForClient(order),
    });
  } catch (err) {
    if (isLocallyExpired) {
      await db
        .collection("orders")
        .updateOne({ id: order.id }, { $set: { status: "EXPIRED" } });
      return NextResponse.json({
        paid: false,
        status: "EXPIRED",
        expired: true,
        expiresAt: order.expiresAt || new Date(sessionExpiresMs).toISOString(),
        order: sanitizeOrderForClient({ ...order, status: "EXPIRED" }),
      });
    }

    return NextResponse.json(
      {
        paid: false,
        status: "PENDING",
        expired: false,
        expiresAt: order.expiresAt || new Date(sessionExpiresMs).toISOString(),
        verifyWarning:
          err instanceof Error
            ? err.message
            : "Unable to verify payment with FamGateway.",
        order: sanitizeOrderForClient(order),
      },
      { status: 200 }
    );
  }
}
