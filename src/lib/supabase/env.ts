const PLACEHOLDER_MARKERS = [
  "your-project-ref",
  "your-supabase-anon-key",
  "your-supabase-service-role-key",
];

export function isConfiguredValue(value: string | undefined): boolean {
  const trimmed = value?.trim() ?? "";
  if (!trimmed) return false;
  return !PLACEHOLDER_MARKERS.some((marker) => trimmed.includes(marker));
}

export function isValidHttpUrl(value: string | undefined): boolean {
  if (!isConfiguredValue(value)) return false;
  try {
    const parsed = new URL(value!.trim());
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function isSupabaseConfigured(): boolean {
  return (
    isValidHttpUrl(process.env.NEXT_PUBLIC_SUPABASE_URL) &&
    isConfiguredValue(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)
  );
}

export function getSupabaseEnv() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

  if (!isValidHttpUrl(url) || !isConfiguredValue(anonKey)) {
    throw new Error(
      "Missing or placeholder NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY environment variables."
    );
  }

  return { url: url!, anonKey: anonKey! };
}
