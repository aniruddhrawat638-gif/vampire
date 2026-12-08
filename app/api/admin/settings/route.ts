import { NextRequest, NextResponse } from "next/server";
import { connection } from "next/server";
import { getDatabaseIfAvailable } from "@/lib/mongodb";
import {
  AdminSettings,
  loadAdminSettings,
  saveAdminSettings,
} from "@/lib/settings";
import { sendTestSmtpEmail } from "@/lib/mailer";
import { sendDiscordTestAlert } from "@/lib/discord";

function toPublicSettings(s: AdminSettings) {
  return {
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
  const { db, error } = await getDatabaseIfAvailable();
  const settings = await loadAdminSettings(db);

  return NextResponse.json({
    settings: toPublicSettings(settings),
    dbConnected: Boolean(db),
    dbError: error,
  });
}

export async function PUT(req: NextRequest) {
  const { db, error } = await getDatabaseIfAvailable();
  if (!db) {
    return NextResponse.json(
      { error: `MongoDB unavailable: ${error}` },
      { status: 503 }
    );
  }

  let body: Partial<AdminSettings>;
  try {
    body = (await req.json()) as Partial<AdminSettings>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const saved = await saveAdminSettings(db, body);
  return NextResponse.json({
    saved: true,
    settings: toPublicSettings(saved),
  });
}

export async function POST(req: NextRequest) {
  const { db } = await getDatabaseIfAvailable();
  const settings = await loadAdminSettings(db);

  const body = (await req.json().catch(() => ({}))) as {
    action?: "test-email" | "test-discord";
    testRecipient?: string;
    webhookUrl?: string;
  };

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
    return NextResponse.json({ ok: true, message: `Test email sent to ${target}` });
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
    return NextResponse.json({ ok: true, message: "Test Discord alert delivered." });
  }

  return NextResponse.json({ error: "Unknown test action." }, { status: 400 });
}
