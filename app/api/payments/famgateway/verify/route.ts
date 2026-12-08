import { NextRequest, NextResponse } from "next/server";
import { connection } from "next/server";
import { getDatabaseIfAvailable } from "@/lib/mongodb";
import { loadAdminSettings } from "@/lib/settings";
import { checkFamGatewayStatus } from "@/lib/famgateway";
import { fulfillVerifiedOrder, StoredOrderDoc } from "@/lib/fulfillment";

export async function GET(req: NextRequest) {
  await connection();
  const orderId = (req.nextUrl.searchParams.get("orderId") || "").trim();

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
    return NextResponse.json({
      paid: true,
      status: "SUCCESS",
      utr: order.utr,
      emailSent: order.emailSent,
      discordNotified: order.discordNotified,
      order,
    });
  }

  if (!order.famgatewayOrderId) {
    return NextResponse.json({
      paid: false,
      status: "PENDING",
      order,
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

      return NextResponse.json({
        paid: true,
        status: "SUCCESS",
        utr: fgStatus.utr,
        emailSent: fulfilled?.emailSent,
        emailError: fulfilled?.emailError,
        discordNotified: fulfilled?.discordNotified,
        order: fulfilled,
      });
    }

    if (fgStatus.orderStatus === "EXPIRED" || fgStatus.orderStatus === "FAILED") {
      await db
        .collection("orders")
        .updateOne({ id: order.id }, { $set: { status: "EXPIRED" } });
    }

    return NextResponse.json({
      paid: false,
      status: fgStatus.orderStatus,
      order,
    });
  } catch (err) {
    return NextResponse.json(
      {
        paid: false,
        status: "PENDING",
        error:
          err instanceof Error
            ? err.message
            : "Unable to verify payment with FamGateway.",
        order,
      },
      { status: 200 }
    );
  }
}
