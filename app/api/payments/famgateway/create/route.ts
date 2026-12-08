import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { getDatabaseIfAvailable } from "@/lib/mongodb";
import { loadAdminSettings } from "@/lib/settings";
import { createFamGatewayOrder } from "@/lib/famgateway";
import { StoredOrderDoc } from "@/lib/fulfillment";
import { Product } from "@/lib/catalog";
import { ensureSeedProducts } from "@/lib/db-seed";

interface CreatePaymentBody {
  email: string;
  customerName?: string;
  customerPhone?: string;
  items: { productId: string; quantity: number }[];
}

export async function POST(req: NextRequest) {
  const { db, error } = await getDatabaseIfAvailable();
  if (!db) {
    return NextResponse.json(
      {
        error: `MongoDB unavailable (${error}). Start MongoDB or configure MONGODB_URI in .env.local.`,
      },
      { status: 503 }
    );
  }

  let body: CreatePaymentBody;
  try {
    body = (await req.json()) as CreatePaymentBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const email = (body.email || "").trim();
  if (!email || !email.includes("@")) {
    return NextResponse.json(
      { error: "A valid delivery email is required for credential dispatch." },
      { status: 400 }
    );
  }

  if (!Array.isArray(body.items) || body.items.length === 0) {
    return NextResponse.json(
      { error: "Your acquisition bag is empty." },
      { status: 400 }
    );
  }

  await ensureSeedProducts(db);

  const productsCol = db.collection<Product>("products");
  const lineItems: StoredOrderDoc["items"] = [];
  let totalUsd = 0;

  for (const reqItem of body.items) {
    const qty = Math.max(1, Math.floor(Number(reqItem.quantity) || 1));
    const product = await productsCol.findOne(
      { $or: [{ id: reqItem.productId }, { slug: reqItem.productId }] },
      { projection: { _id: 0 } }
    );
    if (!product) {
      return NextResponse.json(
        { error: `Product ${reqItem.productId} not found in archive.` },
        { status: 404 }
      );
    }
    if (product.stock <= 0) {
      return NextResponse.json(
        {
          error: `Out of stock: "${product.title}" is currently unavailable.`,
        },
        { status: 409 }
      );
    }
    if (product.stock < qty) {
      return NextResponse.json(
        {
          error: `Limited stock: only ${product.stock} unit(s) available for "${product.title}".`,
        },
        { status: 409 }
      );
    }
    lineItems.push({
      productId: product.id,
      sku: product.sku,
      title: product.title,
      priceUsd: product.priceUsd,
      quantity: qty,
    });
    totalUsd += product.priceUsd * qty;
  }

  const settings = await loadAdminSettings(db);
  const amountInr = Math.max(1, Math.round(totalUsd * settings.usdToInrRate));

  const orderId = `VM-2026-${Math.floor(1000 + Math.random() * 9000)}`;
  const receiptToken = crypto.randomBytes(24).toString("hex");
  const origin = req.nextUrl.origin;
  const webhookUrl = `${origin}/api/payments/famgateway/webhook`;

  let fgOrder;
  try {
    fgOrder = await createFamGatewayOrder({
      settings,
      amountInr,
      customerName: (body.customerName || email.split("@")[0] || "Collector").trim(),
      customerEmail: email,
      customerPhone: body.customerPhone?.trim(),
      note: `Vampire Mart ${orderId}`,
      redirectUrl: `${origin}/?order=${encodeURIComponent(orderId)}&token=${encodeURIComponent(receiptToken)}`,
      webhookUrl,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to initialize FamGateway UPI payment.",
      },
      { status: 400 }
    );
  }

  const now = new Date().toISOString();
  const expiresAt =
    fgOrder.expiresAt || new Date(Date.now() + 5 * 60 * 1000).toISOString();

  const orderDoc: StoredOrderDoc = {
    id: orderId,
    date: now.slice(0, 10),
    email,
    customerName: body.customerName?.trim(),
    customerPhone: body.customerPhone?.trim(),
    items: lineItems,
    totalUsd,
    amountInr,
    famgatewayOrderId: fgOrder.orderId,
    qrUrl: fgOrder.qrUrl,
    checkoutUrl: fgOrder.checkoutUrl,
    upiIntent: fgOrder.upiIntent,
    expiresAt,
    expiresAtIst: fgOrder.expiresAtIst,
    receiptToken,
    status: "PAYMENT PENDING",
    fulfillmentState: "PENDING_FULFILLMENT",
    createdAt: now,
  };

  await db.collection<StoredOrderDoc>("orders").insertOne(orderDoc);

  return NextResponse.json(
    {
      orderId,
      famgatewayOrderId: fgOrder.orderId,
      amountInr,
      amountUsd: totalUsd,
      upiId: fgOrder.upiId,
      qrUrl: fgOrder.qrUrl,
      checkoutUrl: fgOrder.checkoutUrl,
      upiIntent: fgOrder.upiIntent,
      expiresAt,
      expiresAtIst: fgOrder.expiresAtIst,
      receiptToken,
      items: lineItems,
    },
    { status: 201 }
  );
}
