import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { mcpConnections, type McpConnection } from "@/db/schema";
import {
  discoverNubankOAuthMetadata,
  getNubankMcpUrl,
} from "@/lib/mcp/nubank";

export const NUBANK_PROVIDER = "nubank";
export const NUBANK_OAUTH_SCOPE = "agent:read";

export const OAUTH_COOKIES = {
  state: "nubank_oauth_state",
  verifier: "nubank_oauth_verifier",
  clientId: "nubank_oauth_client_id",
  redirectUri: "nubank_oauth_redirect_uri",
} as const;

interface AuthorizationServerMetadata {
  authorization_endpoint: string;
  token_endpoint: string;
  registration_endpoint?: string;
}

interface TokenResponse {
  access_token: string;
  refresh_token?: string;
  expires_in?: number;
  scope?: string;
  token_type?: string;
}

function base64UrlEncode(buffer: Buffer): string {
  return buffer
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

export function generateCodeVerifier(): string {
  return base64UrlEncode(crypto.randomBytes(32));
}

export function generateCodeChallenge(verifier: string): string {
  const hash = crypto.createHash("sha256").update(verifier).digest();
  return base64UrlEncode(hash);
}

export function generateState(): string {
  return base64UrlEncode(crypto.randomBytes(16));
}

export function getRedirectUri(origin: string): string {
  return (
    process.env.NUBANK_OAUTH_REDIRECT_URI?.trim() ||
    `${origin}/api/mcp/nubank/callback`
  );
}

export async function getNubankAuthMetadata(): Promise<AuthorizationServerMetadata> {
  const discovery = await discoverNubankOAuthMetadata();
  const authServer = discovery.authorizationServer as
    | Partial<AuthorizationServerMetadata>
    | null;

  if (!authServer?.authorization_endpoint || !authServer?.token_endpoint) {
    throw new Error(
      discovery.error ??
        "Não foi possível obter os endpoints OAuth do servidor MCP do Nubank."
    );
  }

  return {
    authorization_endpoint: authServer.authorization_endpoint,
    token_endpoint: authServer.token_endpoint,
    registration_endpoint: authServer.registration_endpoint,
  };
}

export async function registerNubankOAuthClient(
  registrationEndpoint: string,
  redirectUri: string
): Promise<string> {
  const response = await fetch(registrationEndpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      client_name: "Carteira",
      redirect_uris: [redirectUri],
      grant_types: ["authorization_code"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
      scope: NUBANK_OAUTH_SCOPE,
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
  });

  if (!response.ok) {
    const body = await response.text().catch(() => "");
    throw new Error(
      `Falha ao registrar cliente OAuth no Nubank (${response.status}): ${body || response.statusText}`
    );
  }

  const data = (await response.json()) as { client_id?: string };
  if (!data.client_id) {
    throw new Error("O Nubank não retornou client_id no registro dinâmico.");
  }

  return data.client_id;
}

export async function exchangeCodeForToken(params: {
  tokenEndpoint: string;
  code: string;
  codeVerifier: string;
  clientId: string;
  redirectUri: string;
}): Promise<TokenResponse> {
  const body = new URLSearchParams({
    grant_type: "authorization_code",
    code: params.code,
    redirect_uri: params.redirectUri,
    client_id: params.clientId,
    code_verifier: params.codeVerifier,
    resource: getNubankMcpUrl(),
  });

  const response = await fetch(params.tokenEndpoint, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
  });

  if (!response.ok) {
    const text = await response.text().catch(() => "");
    throw new Error(
      `Falha ao trocar code por token (${response.status}): ${text || response.statusText}`
    );
  }

  const data = (await response.json()) as Partial<TokenResponse>;
  if (!data.access_token) {
    throw new Error("O servidor OAuth do Nubank não retornou access_token.");
  }

  return {
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    expires_in: data.expires_in,
    scope: data.scope,
    token_type: data.token_type,
  };
}

export async function getStoredNubankConnection(): Promise<McpConnection | null> {
  if (!process.env.DATABASE_URL) {
    return null;
  }
  const db = getDb();
  const [row] = await db
    .select()
    .from(mcpConnections)
    .where(eq(mcpConnections.provider, NUBANK_PROVIDER))
    .limit(1);
  return row ?? null;
}

export async function saveNubankConnection(params: {
  clientId: string;
  accessToken: string;
  refreshToken?: string;
  expiresIn?: number;
  scope?: string;
}): Promise<void> {
  const db = getDb();
  const tokenExpiresAt = params.expiresIn
    ? new Date(Date.now() + params.expiresIn * 1000)
    : null;

  await db
    .insert(mcpConnections)
    .values({
      provider: NUBANK_PROVIDER,
      serverUrl: getNubankMcpUrl(),
      clientId: params.clientId,
      accessToken: params.accessToken,
      refreshToken: params.refreshToken ?? null,
      tokenExpiresAt,
      scope: params.scope ?? NUBANK_OAUTH_SCOPE,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: mcpConnections.provider,
      set: {
        serverUrl: getNubankMcpUrl(),
        clientId: params.clientId,
        accessToken: params.accessToken,
        refreshToken: params.refreshToken ?? null,
        tokenExpiresAt,
        scope: params.scope ?? NUBANK_OAUTH_SCOPE,
        updatedAt: new Date(),
      },
    });
}

export async function clearNubankConnection(): Promise<void> {
  if (!process.env.DATABASE_URL) {
    return;
  }
  const db = getDb();
  await db
    .delete(mcpConnections)
    .where(eq(mcpConnections.provider, NUBANK_PROVIDER));
}
