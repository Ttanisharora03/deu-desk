import { randomBytes } from "node:crypto";

// Matches both Postgres-generated 64-hex tokens and future 32..128 hex tokens.
const CLIENT_TOKEN_REGEX = /^[a-f0-9]{32,128}$/i;

export function generateClientToken(): string {
  // 32 random bytes = 256 bits of entropy (64 lowercase hex characters)
  return randomBytes(32).toString("hex");
}

export function isValidClientToken(token: string): boolean {
  return CLIENT_TOKEN_REGEX.test(token.trim());
}
