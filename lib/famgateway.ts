import { AdminSettings } from "@/lib/settings";

export interface FamGatewayCreateResponse {
  orderId: string;
  amount: string;
  payableAmount: string;
  upiId?: string;
  qrUrl?: string;
  checkoutUrl?: string;
  upiIntent?: string;
  expiresAtIst?: string;
}

export interface FamGatewayStatusResponse {
  orderId: string;
  orderStatus: "SUCCESS" | "PENDING" | "EXPIRED" | "FAILED";
  utr?: string;
  paidAt?: string;
  amount?: string;
}

export async function createFamGatewayOrder(params: {
  settings: AdminSettings;
  amountInr: number;
  customerName: string;
  customerPhone?: string;
  note: string;
  redirectUrl?: string;
  webhookUrl?: string;
}): Promise<FamGatewayCreateResponse> {
  const { settings, amountInr, customerName, customerPhone, note, redirectUrl, webhookUrl } =
    params;

  if (!settings.famgatewayApiKey) {
    throw new Error(
      "FamGateway API Key is not configured. Add it in Admin Console -> Integrations & Email."
    );
  }

  const baseUrl = (settings.famgatewayBaseUrl || "https://famgateway.in").replace(
    /\/+$/,
    ""
  );

  const res = await fetch(`${baseUrl}/api/create-order`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Api-Key": settings.famgatewayApiKey,
      Authorization: `Bearer ${settings.famgatewayApiKey}`,
    },
    body: JSON.stringify({
      amount: amountInr.toFixed(2),
      customer_name: customerName || "Vampire Mart Collector",
      customer_phone: customerPhone || undefined,
      note,
      redirect_url: redirectUrl,
      webhook_url: webhookUrl,
    }),
  });

  const json = (await res.json().catch(() => ({}))) as {
    status?: string;
    message?: string;
    error?: string;
    data?: {
      order_id?: string;
      amount?: string;
      payable_amount?: string;
      upi_id?: string;
      qr_url?: string;
      checkout_url?: string;
      upi_intent?: string;
      expires_at_ist?: string;
    };
  };

  if (!res.ok || json.status === "error" || !json.data?.order_id) {
    throw new Error(
      json.message ||
        json.error ||
        `FamGateway create-order failed (HTTP ${res.status})`
    );
  }

  return {
    orderId: json.data.order_id,
    amount: json.data.amount || amountInr.toFixed(2),
    payableAmount: json.data.payable_amount || amountInr.toFixed(2),
    upiId: json.data.upi_id,
    qrUrl: json.data.qr_url,
    checkoutUrl: json.data.checkout_url,
    upiIntent: json.data.upi_intent,
    expiresAtIst: json.data.expires_at_ist,
  };
}

export async function checkFamGatewayStatus(params: {
  settings: AdminSettings;
  famgatewayOrderId: string;
}): Promise<FamGatewayStatusResponse> {
  const { settings, famgatewayOrderId } = params;

  if (!settings.famgatewayApiKey) {
    throw new Error("FamGateway API Key is not configured.");
  }

  const baseUrl = (settings.famgatewayBaseUrl || "https://famgateway.in").replace(
    /\/+$/,
    ""
  );

  const endpoints = [
    `${baseUrl}/api/verify-order.php?order_id=${encodeURIComponent(famgatewayOrderId)}`,
    `${baseUrl}/api/checkout-status.php?order_id=${encodeURIComponent(famgatewayOrderId)}`,
  ];

  let lastError = "Unable to verify FamGateway order status.";

  for (const url of endpoints) {
    try {
      const res = await fetch(url, {
        method: "GET",
        headers: {
          "X-Api-Key": settings.famgatewayApiKey,
          Authorization: `Bearer ${settings.famgatewayApiKey}`,
        },
        cache: "no-store",
      });

      if (res.status === 404) continue;

      const json = (await res.json().catch(() => ({}))) as {
        status?: string;
        message?: string;
        data?: {
          order_id?: string;
          amount?: string;
          order_status?: string;
          status?: string;
          utr?: string;
          paid_at?: string;
        };
        order_id?: string;
        amount?: string;
        order_status?: string;
        utr?: string;
        paid_at?: string;
      };

      if (
        !res.ok ||
        (!json.data &&
          (!json.status || json.status.toLowerCase() === "error"))
      ) {
        lastError = json.message || `FamGateway returned HTTP ${res.status}`;
        continue;
      }

      const rawStatus = (
        json.data?.order_status ||
        json.data?.status ||
        json.order_status ||
        (!json.data ? json.status : undefined) ||
        "PENDING"
      ).toUpperCase();

      let orderStatus: FamGatewayStatusResponse["orderStatus"] = "PENDING";
      if (rawStatus === "SUCCESS" || rawStatus === "PAID" || rawStatus === "COMPLETED") {
        orderStatus = "SUCCESS";
      } else if (rawStatus === "EXPIRED") {
        orderStatus = "EXPIRED";
      } else if (rawStatus === "FAILED") {
        orderStatus = "FAILED";
      }

      return {
        orderId: json.data?.order_id || json.order_id || famgatewayOrderId,
        orderStatus,
        utr: json.data?.utr || json.utr,
        paidAt: json.data?.paid_at || json.paid_at,
        amount: json.data?.amount || json.amount,
      };
    } catch (err) {
      lastError = err instanceof Error ? err.message : lastError;
    }
  }

  throw new Error(lastError);
}
