import { NextRequest, NextResponse } from "next/server";
import { getDatabaseIfAvailable } from "@/lib/mongodb";
import { loadAdminSettings } from "@/lib/settings";
import { checkFamGatewayStatus } from "@/lib/famgateway";
import { fulfillVerifiedOrder, StoredOrderDoc } from "@/lib/fulfillment";

export async function POST(req: NextRequest) {
  const { db, error } = await getDatabaseIfAvailable();
  if (!db) {
    return NextResponse.json(
      { error: `MongoDB unavailable: ${error}` },
      { status: 503 }
    );
  }

  const rawBody = (await req.json().catch(() => ({}))) as {
    order_id?: string;
    data?: { order_id?: string; utr?: string; paid_at?: string };
    utr?: string;
    paid_at?: string;
  };

  const famgatewayOrderId = (
    rawBody.order_id ||
    rawBody.data?.order_id ||
    ""
  ).trim();

  if (!famgatewayOrderId) {
    return NextResponse.json(
      { error: "Missing order_id in FamGateway webhook payload." },
      { status: 400 }
    );
  }

  const order = await db
    .collection<StoredOrderDoc>("orders")
    .findOne(
      { famgatewayOrderId },
      { projection: { _id: 0 } }
    );

  if (!order) {
    return NextResponse.json(
      { error: "Order matching FamGateway order_id not found." },
      { status: 404 }
    );
  }

  if (order.fulfillmentState === "FULFILLED") {
    return NextResponse.json({ ok: true, alreadyFulfilled: true, orderId: order.id });
  }

  // Re-verify directly against FamGateway API before releasing credentials
  const settings = await loadAdminSettings(db);
  const verified = await checkFamGatewayStatus({
    settings,
    famgatewayOrderId,
  });

  if (verified.orderStatus !== "SUCCESS") {
    return NextResponse.json({
      ok: false,
      status: verified.orderStatus,
      orderId: order.id,
    });
  }

  const fulfilled = await fulfillVerifiedOrder({
    db,
    orderId: order.id,
    utr: verified.utr || rawBody.utr || rawBody.data?.utr,
    paidAt: verified.paidAt || rawBody.paid_at || rawBody.data?.paid_at,
  });

  return NextResponse.json({
    ok: true,
    fulfilled: true,
    orderId: order.id,
    emailSent: fulfilled?.emailSent,
    discordNotified: fulfilled?.discordNotified,
  });
}
