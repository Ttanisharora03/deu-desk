import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";

const TOKEN_PREFIX = "dd_live_";

export function generateMcpSecret(): { plaintext: string; hash: string } {
  const raw = randomBytes(24).toString("hex");
  const plaintext = `${TOKEN_PREFIX}${raw}`;
  return {
    plaintext,
    hash: hashMcpSecret(plaintext),
  };
}

export function hashMcpSecret(token: string): string {
  return createHash("sha256").update(token.trim()).digest("hex");
}

function extractBearerToken(request: Request): string | null {
  const authHeader = request.headers.get("authorization");
  if (authHeader) {
    const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
    if (match?.[1]) return match[1].trim();
  }

  const apiKeyHeader = request.headers.get("x-api-key");
  if (apiKeyHeader?.trim()) {
    return apiKeyHeader.trim();
  }

  return null;
}

export interface AuthenticatedMcpUser {
  userId: string;
  tokenId: string;
}

/**
 * Validates the per-user MCP secret key from Authorization: Bearer <key>
 * (or x-api-key header) against SHA-256 hashes in public.mcp_tokens.
 */
export async function authenticateMcpRequest(
  request: Request
): Promise<AuthenticatedMcpUser | null> {
  const token = extractBearerToken(request);
  if (!token) return null;

  const candidateHash = hashMcpSecret(token);
  const admin = createAdminClient();

  const { data: row, error } = await admin
    .from("mcp_tokens")
    .select("id, user_id, token_hash")
    .eq("token_hash", candidateHash)
    .maybeSingle();

  if (error || !row) return null;

  // Constant-time comparison on the hex digest
  const expectedBuf = Buffer.from(row.token_hash, "utf8");
  const actualBuf = Buffer.from(candidateHash, "utf8");
  if (
    expectedBuf.length !== actualBuf.length ||
    !timingSafeEqual(expectedBuf, actualBuf)
  ) {
    return null;
  }

  // Update last_used_at (await so the lazy PostgREST builder executes before serverless exit)
  await admin
    .from("mcp_tokens")
    .update({ last_used_at: new Date().toISOString() })
    .eq("id", row.id);

  return {
    userId: row.user_id as string,
    tokenId: row.id as string,
  };
}
