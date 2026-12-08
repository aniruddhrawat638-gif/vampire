export async function verifyTurnstileToken(params: {
  token: string;
  secretKey: string;
  remoteIp?: string | null;
}): Promise<{ ok: boolean; errorCodes?: string[] }> {
  const { token, secretKey, remoteIp } = params;

  if (!secretKey) {
    // Turnstile not configured yet
    return { ok: true };
  }

  if (!token || !token.trim()) {
    return { ok: false, errorCodes: ["missing-input-response"] };
  }

  try {
    const body = new URLSearchParams();
    body.set("secret", secretKey);
    body.set("response", token.trim());
    if (remoteIp) {
      body.set("remoteip", remoteIp);
    }

    const res = await fetch(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: body.toString(),
        cache: "no-store",
      }
    );

    const data = (await res.json()) as {
      success?: boolean;
      "error-codes"?: string[];
    };

    return {
      ok: Boolean(data.success),
      errorCodes: data["error-codes"],
    };
  } catch {
    return { ok: false, errorCodes: ["turnstile-network-error"] };
  }
}
