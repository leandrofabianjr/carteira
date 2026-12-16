import { NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";
import {
  discoverNubankOAuthMetadata,
  getNubankMcpUrl,
  listNubankMcpTools,
} from "@/lib/mcp/nubank";
import {
  clearNubankConnection,
  getStoredNubankConnection,
} from "@/lib/mcp/nubank-oauth";

export async function GET() {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  const serverUrl = getNubankMcpUrl();
  const oauthMetadata = await discoverNubankOAuthMetadata();

  let accessToken: string | undefined;
  let tokenSource: "database" | "env" | null = null;
  let scope: string | null = null;
  let tokenExpiresAt: string | null = null;

  try {
    const stored = await getStoredNubankConnection();
    if (stored?.accessToken) {
      accessToken = stored.accessToken;
      tokenSource = "database";
      scope = stored.scope;
      tokenExpiresAt = stored.tokenExpiresAt
        ? stored.tokenExpiresAt.toISOString()
        : null;
    }
  } catch {
    // Se o banco ainda não estiver acessível, tenta fallback via env
  }

  if (!accessToken) {
    const envToken = process.env.NUBANK_MCP_ACCESS_TOKEN?.trim();
    if (envToken) {
      accessToken = envToken;
      tokenSource = "env";
    }
  }

  if (!accessToken) {
    return NextResponse.json({
      status: "missing_token",
      serverUrl,
      tokenSource: null,
      message:
        "Clique em 'Conectar conta Nubank' para autenticar via OAuth 2.0 (escopo agent:read).",
      oauthMetadata,
    });
  }

  try {
    const toolsResult = await listNubankMcpTools(accessToken);
    return NextResponse.json({
      status: "connected",
      serverUrl,
      tokenSource,
      scope,
      tokenExpiresAt,
      tools: toolsResult.tools,
      oauthMetadata,
    });
  } catch (err) {
    return NextResponse.json(
      {
        status: "connection_error",
        serverUrl,
        tokenSource,
        scope,
        tokenExpiresAt,
        error:
          err instanceof Error
            ? err.message
            : "Falha ao conectar no servidor MCP do Nubank",
        oauthMetadata,
      },
      { status: 502 }
    );
  }
}

export async function DELETE() {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  try {
    await clearNubankConnection();
    return NextResponse.json({ status: "disconnected" });
  } catch (err) {
    return NextResponse.json(
      {
        status: "error",
        error:
          err instanceof Error ? err.message : "Erro ao desconectar conta.",
      },
      { status: 500 }
    );
  }
}
