import { Db } from "mongodb";
import {
  decryptVaultUnits,
  EncryptedVaultBlob,
  encryptVaultUnits,
  VaultCredentialUnit,
} from "@/lib/crypto";
import { loadAdminSettings } from "@/lib/settings";
import {
  DispatchedItemEmail,
  sendCredentialDispatchEmail,
} from "@/lib/mailer";
import {
  sendDiscordSalesAlert,
  sendDiscordStockAlert,
} from "@/lib/discord";
import { Product } from "@/lib/catalog";

export interface StoredOrderDoc {
  id: string;
  date: string;
  email: string;
  customerName?: string;
  customerPhone?: string;
  items: {
    productId: string;
    sku?: string;
    title: string;
    priceUsd: number;
    quantity: number;
  }[];
  totalUsd: number;
  amountInr: number;
  famgatewayOrderId?: string;
  utr?: string;
  paidAt?: string;
  qrUrl?: string;
  checkoutUrl?: string;
  upiIntent?: string;
  status: "PAYMENT PENDING" | "DISPATCHED" | "HANDOVER PENDING" | "EXPIRED";
  fulfillmentState: "PENDING_FULFILLMENT" | "FULFILLING" | "FULFILLED";
  emailSent?: boolean;
  emailError?: string;
  discordNotified?: boolean;
  dispatchedCount?: number;
  createdAt: string;
}

interface VaultDoc {
  productId: string;
  sku: string;
  unitCount?: number;
  encrypted: EncryptedVaultBlob;
  createdAt: string;
}

export async function fulfillVerifiedOrder(params: {
  db: Db;
  orderId: string;
  utr?: string;
  paidAt?: string;
}): Promise<StoredOrderDoc | null> {
  const { db, orderId, utr, paidAt } = params;
  const ordersCol = db.collection<StoredOrderDoc>("orders");

  // Atomically claim fulfillment lock to prevent duplicate email / double credential removal
  const locked = await ordersCol.findOneAndUpdate(
    {
      $or: [{ id: orderId }, { famgatewayOrderId: orderId }],
      fulfillmentState: "PENDING_FULFILLMENT",
    },
    {
      $set: {
        fulfillmentState: "FULFILLING",
        utr: utr || undefined,
        paidAt: paidAt || new Date().toISOString(),
      },
    },
    { returnDocument: "after", projection: { _id: 0 } }
  );

  if (!locked) {
    // Already fulfilling or fulfilled; return current document
    return ordersCol.findOne(
      { $or: [{ id: orderId }, { famgatewayOrderId: orderId }] },
      { projection: { _id: 0 } }
    );
  }

  const settings = await loadAdminSettings(db);
  const vaultsCol = db.collection<VaultDoc>("credential_vaults");
  const productsCol = db.collection<Product>("products");

  const dispatchedForEmail: DispatchedItemEmail[] = [];
  const stockAlerts: { title: string; sku: string; remaining: number }[] = [];

  for (const line of locked.items) {
    const product = await productsCol.findOne(
      { id: line.productId },
      { projection: { _id: 0 } }
    );
    const vaultDoc = await vaultsCol.findOne(
      { productId: line.productId },
      { projection: { _id: 0 } }
    );

    if (!vaultDoc) continue;

    let units: VaultCredentialUnit[] = [];
    try {
      units = decryptVaultUnits(vaultDoc.encrypted);
    } catch {
      continue;
    }

    const availableUnits = units.filter((u) => u.status === "AVAILABLE");
    const toClaim = availableUnits.slice(0, line.quantity);
    const claimedIds = new Set(toClaim.map((u) => u.id));

    for (const unit of toClaim) {
      dispatchedForEmail.push({
        productTitle: line.title,
        sku: product?.sku || line.sku || line.productId,
        unit,
      });
    }

    // Remove purchased credentials from the encrypted vault
    const remainingUnits = units.filter((u) => !claimedIds.has(u.id));
    const reEncrypted = encryptVaultUnits(remainingUnits);
    const remainingStock = remainingUnits.filter(
      (u) => u.status === "AVAILABLE"
    ).length;

    await vaultsCol.updateOne(
      { productId: line.productId },
      {
        $set: {
          unitCount: remainingUnits.length,
          encrypted: reEncrypted,
          updatedAt: new Date().toISOString(),
        },
      }
    );

    await productsCol.updateOne(
      { id: line.productId },
      { $set: { stock: remainingStock } }
    );

    if (remainingStock <= settings.lowStockThreshold) {
      stockAlerts.push({
        title: line.title,
        sku: product?.sku || line.sku || line.productId,
        remaining: remainingStock,
      });
    }
  }

  // Send credential email to buyer via configured Admin SMTP
  const emailResult = await sendCredentialDispatchEmail({
    settings,
    toEmail: locked.email,
    orderId: locked.id,
    famgatewayOrderId: locked.famgatewayOrderId,
    utr: utr || locked.utr,
    amountInr: locked.amountInr,
    amountUsd: locked.totalUsd,
    items: dispatchedForEmail,
  });

  // Send Discord Sales Alert
  const itemsSummary = locked.items
    .map((i) => `${i.title} ×${i.quantity}`)
    .join(", ");

  const salesAlert = await sendDiscordSalesAlert({
    settings,
    orderId: locked.id,
    famgatewayOrderId: locked.famgatewayOrderId,
    utr: utr || locked.utr,
    buyerEmail: locked.email,
    amountInr: locked.amountInr,
    amountUsd: locked.totalUsd,
    itemsSummary,
    emailSent: emailResult.sent,
    unitsRemoved: dispatchedForEmail.length,
  });

  // Send Discord Stock Alert(s) when stock <= threshold
  for (const alert of stockAlerts) {
    await sendDiscordStockAlert({
      settings,
      productTitle: alert.title,
      sku: alert.sku,
      remainingStock: alert.remaining,
    });
  }

  const finalStatus =
    dispatchedForEmail.length > 0 && emailResult.sent
      ? "DISPATCHED"
      : "HANDOVER PENDING";

  const finalized = await ordersCol.findOneAndUpdate(
    { id: locked.id },
    {
      $set: {
        status: finalStatus,
        fulfillmentState: "FULFILLED",
        utr: utr || locked.utr,
        paidAt: paidAt || locked.paidAt || new Date().toISOString(),
        emailSent: emailResult.sent,
        emailError: emailResult.error,
        discordNotified: salesAlert.ok,
        dispatchedCount: dispatchedForEmail.length,
      },
    },
    { returnDocument: "after", projection: { _id: 0 } }
  );

  return finalized;
}
