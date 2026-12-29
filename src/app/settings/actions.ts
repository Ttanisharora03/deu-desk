"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { generateMcpSecret } from "@/lib/mcp/auth";

export interface CreateTokenState {
  error?: string;
  createdToken?: string;
  createdLabel?: string;
}

async function requireUser() {
  if (!isSupabaseConfigured()) {
    redirect("/login?error=Configure+Supabase+environment+variables+first");
  }
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  return { supabase, user };
}

export async function updateProfile(formData: FormData) {
  const { supabase, user } = await requireUser();

  const businessName = String(formData.get("business_name") ?? "").trim() || null;
  const replyToEmail = String(formData.get("reply_to_email") ?? "").trim() || null;
  const defaultUpiId = String(formData.get("default_upi_id") ?? "").trim() || null;

  const { error } = await supabase.from("profiles").upsert({
    id: user.id,
    business_name: businessName,
    reply_to_email: replyToEmail,
    default_upi_id: defaultUpiId,
  });

  if (error) {
    redirect(`/settings?error=${encodeURIComponent(error.message)}`);
  }

  revalidatePath("/settings");
  redirect("/settings?notice=Profile+saved");
}

export async function createMcpToken(
  _prevState: CreateTokenState,
  formData: FormData
): Promise<CreateTokenState> {
  if (!isSupabaseConfigured()) {
    return { error: "Supabase is not configured yet." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "You must be signed in to create an MCP secret key." };
  }

  const label =
    String(formData.get("label") ?? "").trim().slice(0, 60) || "Claude Desktop";
  const { plaintext, hash } = generateMcpSecret();

  const { error } = await supabase.from("mcp_tokens").insert({
    user_id: user.id,
    token_hash: hash,
    label,
  });

  if (error) {
    return { error: error.message };
  }

  revalidatePath("/settings");
  return {
    createdToken: plaintext,
    createdLabel: label,
  };
}

export async function revokeMcpToken(tokenId: string) {
  const { supabase, user } = await requireUser();

  const { error } = await supabase
    .from("mcp_tokens")
    .delete()
    .eq("id", tokenId)
    .eq("user_id", user.id);

  if (error) {
    redirect(`/settings?error=${encodeURIComponent(error.message)}`);
  }

  revalidatePath("/settings");
  redirect("/settings?notice=Secret+key+revoked");
}
