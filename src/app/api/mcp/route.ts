import { NextResponse } from "next/server";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { isSupabaseAdminConfigured } from "@/lib/supabase/admin";
import { authenticateMcpRequest } from "@/lib/mcp/auth";
import { createDueDeskMcpServer } from "@/lib/mcp/tools";
import { resolveAppBaseUrl } from "@/lib/app-url";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function handleMcpRequest(request: Request): Promise<Response> {
  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json(
      {
        error:
          "Server is missing SUPABASE_SERVICE_ROLE_KEY or NEXT_PUBLIC_SUPABASE_URL.",
      },
      { status: 500 }
    );
  }

  const auth = await authenticateMcpRequest(request);
  if (!auth) {
    return NextResponse.json(
      {
        error:
          "Unauthorized. Provide a valid per-user secret key via Authorization: Bearer <key>.",
      },
      {
        status: 401,
        headers: {
          "WWW-Authenticate": 'Bearer realm="DueDesk MCP"',
        },
      }
    );
  }

  const transport = new WebStandardStreamableHTTPServerTransport({
    // Stateless per-request mode — ideal for Vercel serverless functions.
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });

  const server = createDueDeskMcpServer(
    auth.userId,
    resolveAppBaseUrl(request.headers)
  );

  try {
    await server.connect(transport);
    return await transport.handleRequest(request);
  } finally {
    await transport.close();
    await server.close();
  }
}

export async function POST(request: Request) {
  return handleMcpRequest(request);
}

export async function GET(request: Request) {
  return handleMcpRequest(request);
}

export async function DELETE(request: Request) {
  return handleMcpRequest(request);
}
