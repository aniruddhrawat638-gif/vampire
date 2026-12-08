import { Db } from "mongodb";
import {
  decryptSecretString,
  EncryptedVaultBlob,
  encryptSecretString,
} from "@/lib/crypto";

export interface AdminSettings {
  famgatewayBaseUrl: string;
  famgatewayApiKey: string;
  usdToInrRate: number;
  smtpHost: string;
  smtpPort: number;
  smtpSecure: boolean;
  smtpEmail: string;
  smtpPassword: string;
  senderName: string;
  discordSalesWebhookUrl: string;
  discordStockWebhookUrl: string;
  discordDropsWebhookUrl: string;
  lowStockThreshold: number;
}

interface StoredAdminSettingsDoc {
  _id?: string;
  famgatewayBaseUrl?: string;
  famgatewayApiKeyEncrypted?: EncryptedVaultBlob | null;
  usdToInrRate?: number;
  smtpHost?: string;
  smtpPort?: number;
  smtpSecure?: boolean;
  smtpEmail?: string;
  smtpPasswordEncrypted?: EncryptedVaultBlob | null;
  senderName?: string;
  discordSalesWebhookUrl?: string;
  discordStockWebhookUrl?: string;
  discordDropsWebhookUrl?: string;
  lowStockThreshold?: number;
  updatedAt?: string;
}

export function getDefaultSettings(): AdminSettings {
  return {
    famgatewayBaseUrl:
      process.env.FAMGATEWAY_BASE_URL || "https://famgateway.in",
    famgatewayApiKey: process.env.FAMGATEWAY_API_KEY || "",
    usdToInrRate: Number(process.env.USD_TO_INR_RATE) || 84.5,
    smtpHost: process.env.SMTP_HOST || "smtp.gmail.com",
    smtpPort: Number(process.env.SMTP_PORT) || 465,
    smtpSecure: process.env.SMTP_SECURE !== "false",
    smtpEmail: process.env.SMTP_EMAIL || "",
    smtpPassword: process.env.SMTP_PASSWORD || "",
    senderName: process.env.SMTP_SENDER_NAME || "VAMPIRE MART",
    discordSalesWebhookUrl: process.env.DISCORD_SALES_WEBHOOK_URL || "",
    discordStockWebhookUrl: process.env.DISCORD_STOCK_WEBHOOK_URL || "",
    discordDropsWebhookUrl: process.env.DISCORD_DROPS_WEBHOOK_URL || "",
    lowStockThreshold: Number(process.env.LOW_STOCK_THRESHOLD) || 2,
  };
}

export async function loadAdminSettings(db: Db | null): Promise<AdminSettings> {
  const defaults = getDefaultSettings();
  if (!db) return defaults;

  const doc = (await db
    .collection("admin_settings")
    .findOne({ _id: "global" as unknown as never })) as StoredAdminSettingsDoc | null;

  if (!doc) return defaults;

  let famgatewayApiKey = defaults.famgatewayApiKey;
  if (doc.famgatewayApiKeyEncrypted) {
    try {
      famgatewayApiKey = decryptSecretString(doc.famgatewayApiKeyEncrypted);
    } catch {
      famgatewayApiKey = defaults.famgatewayApiKey;
    }
  }

  let smtpPassword = defaults.smtpPassword;
  if (doc.smtpPasswordEncrypted) {
    try {
      smtpPassword = decryptSecretString(doc.smtpPasswordEncrypted);
    } catch {
      smtpPassword = defaults.smtpPassword;
    }
  }

  return {
    famgatewayBaseUrl: doc.famgatewayBaseUrl || defaults.famgatewayBaseUrl,
    famgatewayApiKey,
    usdToInrRate:
      typeof doc.usdToInrRate === "number" && doc.usdToInrRate > 0
        ? doc.usdToInrRate
        : defaults.usdToInrRate,
    smtpHost: doc.smtpHost || defaults.smtpHost,
    smtpPort:
      typeof doc.smtpPort === "number" && doc.smtpPort > 0
        ? doc.smtpPort
        : defaults.smtpPort,
    smtpSecure:
      typeof doc.smtpSecure === "boolean"
        ? doc.smtpSecure
        : defaults.smtpSecure,
    smtpEmail: doc.smtpEmail ?? defaults.smtpEmail,
    smtpPassword,
    senderName: doc.senderName || defaults.senderName,
    discordSalesWebhookUrl:
      doc.discordSalesWebhookUrl ?? defaults.discordSalesWebhookUrl,
    discordStockWebhookUrl:
      doc.discordStockWebhookUrl ?? defaults.discordStockWebhookUrl,
    discordDropsWebhookUrl:
      doc.discordDropsWebhookUrl ?? defaults.discordDropsWebhookUrl,
    lowStockThreshold:
      typeof doc.lowStockThreshold === "number"
        ? doc.lowStockThreshold
        : defaults.lowStockThreshold,
  };
}

export async function saveAdminSettings(
  db: Db,
  input: Partial<AdminSettings>
): Promise<AdminSettings> {
  const current = await loadAdminSettings(db);

  const nextFamKey =
    input.famgatewayApiKey !== undefined && input.famgatewayApiKey.trim() !== ""
      ? input.famgatewayApiKey.trim()
      : current.famgatewayApiKey;

  const nextSmtpPass =
    input.smtpPassword !== undefined && input.smtpPassword.trim() !== ""
      ? input.smtpPassword.trim()
      : current.smtpPassword;

  const doc: StoredAdminSettingsDoc = {
    famgatewayBaseUrl: (
      input.famgatewayBaseUrl ?? current.famgatewayBaseUrl
    ).replace(/\/+$/, ""),
    famgatewayApiKeyEncrypted: nextFamKey
      ? encryptSecretString(nextFamKey)
      : null,
    usdToInrRate: Math.max(1, Number(input.usdToInrRate ?? current.usdToInrRate)),
    smtpHost: (input.smtpHost ?? current.smtpHost).trim(),
    smtpPort: Math.max(1, Number(input.smtpPort ?? current.smtpPort)),
    smtpSecure:
      input.smtpSecure !== undefined ? input.smtpSecure : current.smtpSecure,
    smtpEmail: (input.smtpEmail ?? current.smtpEmail).trim(),
    smtpPasswordEncrypted: nextSmtpPass
      ? encryptSecretString(nextSmtpPass)
      : null,
    senderName: (input.senderName ?? current.senderName).trim() || "VAMPIRE MART",
    discordSalesWebhookUrl: (
      input.discordSalesWebhookUrl ?? current.discordSalesWebhookUrl
    ).trim(),
    discordStockWebhookUrl: (
      input.discordStockWebhookUrl ?? current.discordStockWebhookUrl
    ).trim(),
    discordDropsWebhookUrl: (
      input.discordDropsWebhookUrl ?? current.discordDropsWebhookUrl
    ).trim(),
    lowStockThreshold: Math.max(
      0,
      Number(input.lowStockThreshold ?? current.lowStockThreshold)
    ),
    updatedAt: new Date().toISOString(),
  };

  await db
    .collection("admin_settings")
    .updateOne(
      { _id: "global" as unknown as never },
      { $set: doc },
      { upsert: true }
    );

  return loadAdminSettings(db);
}
