import { NextRequest, NextResponse } from "next/server";
import { connection } from "next/server";
import {
  getDatabaseIfAvailable,
  resetMongoClientCache,
  testMongoConnection,
} from "@/lib/mongodb";
import {
  AdminSettings,
  loadAdminSettings,
  saveAdminSettings,
} from "@/lib/settings";
import { sendTestSmtpEmail } from "@/lib/mailer";
import { sendDiscordTestAlert } from "@/lib/discord";
import { getAuthenticatedOperator } from "@/lib/admin-auth";
import { ensureSeedProducts } from "@/lib/db-seed";

function maskMongoUri(uri: string): string {
  if (!uri) return "";
  try {
    const schemeIdx = uri.indexOf("://");
    const atIdx = uri.indexOf("@");
    if (schemeIdx !== -1 && atIdx !== -1 && atIdx > schemeIdx) {
      const scheme = uri.slice(0, schemeIdx + 3);
      const rest = uri.slice(atIdx + 1);
      return `${scheme}••••:••••@${rest.slice(0, 36)}${rest.length > 36 ? "..." : ""}`;
    }
    return `${uri.slice(0, 20)}...`;
  } catch {
    return "configured";
  }
}

function toPublicSettings(s: AdminSettings) {
  return {
    hasMongodbUri: Boolean(s.mongodbUri),
    mongodbUriPreview: maskMongoUri(s.mongodbUri),
    mongodbDb: s.mongodbDb,
    famgatewayBaseUrl: s.famgatewayBaseUrl,
    hasFamgatewayApiKey: Boolean(s.famgatewayApiKey),
    famgatewayApiKeyPreview: s.famgatewayApiKey
      ? `${s.famgatewayApiKey.slice(0, 6)}••••${s.famgatewayApiKey.slice(-4)}`
      : "",
    usdToInrRate: s.usdToInrRate,
    smtpHost: s.smtpHost,
    smtpPort: s.smtpPort,
    smtpSecure: s.smtpSecure,
    smtpEmail: s.smtpEmail,
    hasSmtpPassword: Boolean(s.smtpPassword),
    senderName: s.senderName,
    discordSalesWebhookUrl: s.discordSalesWebhookUrl,
    discordStockWebhookUrl: s.discordStockWebhookUrl,
    discordDropsWebhookUrl: s.discordDropsWebhookUrl,
    lowStockThreshold: s.lowStockThreshold,
  };
}

export async function GET() {
  await connection();
  const auth = await getAuthenticatedOperator();
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { db, error } = await getDatabaseIfAvailable();
  const settings = await loadAdminSettings(db);

  return NextResponse.json({
    settings: toPublicSettings(settings),
    dbConnected: Boolean(db),
    dbError: error,
  });
}

export async function PUT(req: NextRequest) {
  const auth = await getAuthenticatedOperator();
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: Partial<AdminSettings>;
  try {
    body = (await req.json()) as Partial<AdminSettings>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  // Save locally first so updated MONGODB_URI takes effect immediately
  const preSaved = await saveAdminSettings(null, body);
  if (body.mongodbUri || body.mongodbDb) {
    resetMongoClientCache();
  }

  const { db, error } = await getDatabaseIfAvailable();
  let finalSettings = preSaved;

  if (db) {
    finalSettings = await saveAdminSettings(db, body);
    await ensureSeedProducts(db);
  }

  return NextResponse.json({
    saved: true,
    dbConnected: Boolean(db),
    dbError: error,
    settings: toPublicSettings(finalSettings),
  });
}

export async function POST(req: NextRequest) {
  const auth = await getAuthenticatedOperator();
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { db } = await getDatabaseIfAvailable();
  const settings = await loadAdminSettings(db);

  const body = (await req.json().catch(() => ({}))) as {
    action?: "test-email" | "test-discord" | "test-mongodb";
    testRecipient?: string;
    webhookUrl?: string;
    mongodbUri?: string;
    mongodbDb?: string;
  };

  if (body.action === "test-mongodb") {
    const uri = (body.mongodbUri || settings.mongodbUri || "").trim();
    const dbName = (body.mongodbDb || settings.mongodbDb || "vampire_mart").trim();
    if (!uri) {
      return NextResponse.json(
        { error: "Paste your MongoDB URI first to test connection." },
        { status: 400 }
      );
    }
    const check = await testMongoConnection(uri, dbName);
    if (!check.ok) {
      return NextResponse.json({ error: check.error }, { status: 400 });
    }
    return NextResponse.json({
      ok: true,
      message: `Connected to MongoDB database "${dbName}" successfully.`,
    });
  }

  if (body.action === "test-email") {
    const target = (body.testRecipient || settings.smtpEmail || "").trim();
    if (!target) {
      return NextResponse.json(
        { error: "Provide a recipient email address to send the test email." },
        { status: 400 }
      );
    }
    const res = await sendTestSmtpEmail(settings, target);
    if (!res.sent) {
      return NextResponse.json({ error: res.error }, { status: 400 });
    }
    return NextResponse.json({
      ok: true,
      message: `Test email sent to ${target}`,
    });
  }

  if (body.action === "test-discord") {
    const targetUrl = (
      body.webhookUrl ||
      settings.discordSalesWebhookUrl ||
      settings.discordStockWebhookUrl ||
      ""
    ).trim();
    const res = await sendDiscordTestAlert(targetUrl);
    if (!res.ok) {
      return NextResponse.json({ error: res.error }, { status: 400 });
    }
    return NextResponse.json({
      ok: true,
      message: "Test Discord alert delivered.",
    });
  }

  return NextResponse.json({ error: "Unknown test action." }, { status: 400 });
}
