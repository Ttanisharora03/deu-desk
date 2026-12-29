function normalizeOrigin(raw: string | null | undefined): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(
      trimmed.startsWith("http://") || trimmed.startsWith("https://")
        ? trimmed
        : `https://${trimmed}`
    );
    return parsed.origin.replace(/\/$/, "");
  } catch {
    return null;
  }
}

/**
 * Resolves the canonical public origin for email links, auth callbacks,
 * client payment URLs, and MCP setup snippets.
 * Prefers the live incoming request host, then Vercel's production URL,
 * then NEXT_PUBLIC_APP_URL, and finally http://localhost:3000.
 */
export function resolveAppBaseUrl(requestHeaders?: Headers): string {
  if (requestHeaders) {
    const forwardedHost = requestHeaders
      .get("x-forwarded-host")
      ?.split(",")[0]
      ?.trim();
    const host = forwardedHost || requestHeaders.get("host")?.trim();

    if (host) {
      const forwardedProto = requestHeaders
        .get("x-forwarded-proto")
        ?.split(",")[0]
        ?.trim();
      const proto =
        forwardedProto ||
        (host.startsWith("localhost") || host.startsWith("127.0.0.1")
          ? "http"
          : "https");
      return `${proto}://${host}`;
    }
  }

  const configured = normalizeOrigin(process.env.NEXT_PUBLIC_APP_URL);
  const vercelProd = normalizeOrigin(process.env.VERCEL_PROJECT_PRODUCTION_URL);
  const vercelPreview = normalizeOrigin(process.env.VERCEL_URL);

  if (configured && !configured.includes("localhost")) {
    return configured;
  }
  if (vercelProd) return vercelProd;
  if (vercelPreview) return vercelPreview;
  if (configured) return configured;

  return "http://localhost:3000";
}
