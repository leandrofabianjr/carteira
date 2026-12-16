import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const DEFAULT_NUBANK_MCP_URL = "https://mcp.nubank.com.br/mcp";

export function getNubankMcpUrl(): string {
  return process.env.NUBANK_MCP_URL || DEFAULT_NUBANK_MCP_URL;
}

export interface NubankMcpMetadata {
  serverUrl: string;
  protectedResourceUrl: string;
  protectedResource: unknown;
  authorizationServer: unknown;
  error?: string;
}

/**
 * Descobre os metadados OAuth 2.0 expostos pelo servidor MCP do Nubank
 * (RFC 9728 / RFC 8414) sem exigir um token de acesso.
 */
export async function discoverNubankOAuthMetadata(): Promise<NubankMcpMetadata> {
  const serverUrl = getNubankMcpUrl();
  const origin = new URL(serverUrl).origin;
  const protectedResourceUrl = `${origin}/.well-known/oauth-protected-resource`;

  const result: NubankMcpMetadata = {
    serverUrl,
    protectedResourceUrl,
    protectedResource: null,
    authorizationServer: null,
  };

  try {
    const res = await fetch(protectedResourceUrl, {
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });

    if (res.ok) {
      const resourceMeta = (await res.json()) as {
        authorization_servers?: string[];
      };
      result.protectedResource = resourceMeta;

      const authServer = resourceMeta.authorization_servers?.[0];
      if (authServer) {
        const authMetaUrl = `${authServer.replace(/\/$/, "")}/.well-known/oauth-authorization-server`;
        const authRes = await fetch(authMetaUrl, {
          cache: "no-store",
          signal: AbortSignal.timeout(8000),
        });
        if (authRes.ok) {
          result.authorizationServer = await authRes.json();
        }
      }
    } else {
      result.error = `Resposta ${res.status} ao consultar ${protectedResourceUrl}`;
    }
  } catch (err) {
    result.error =
      err instanceof Error ? err.message : "Erro ao consultar metadados OAuth";
  }

  return result;
}

/**
 * Cria e conecta um cliente MCP ao servidor do Nubank usando um access token OAuth.
 * Sempre feche o cliente com `client.close()` em um bloco `finally`.
 */
export async function createNubankMcpClient(accessToken: string): Promise<Client> {
  const url = new URL(getNubankMcpUrl());

  const transport = new StreamableHTTPClientTransport(url, {
    requestInit: {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
  });

  const client = new Client({
    name: "carteira",
    version: "0.1.0",
  });

  await client.connect(transport);
  return client;
}

/**
 * Lista as ferramentas disponíveis no servidor MCP do Nubank usando o token fornecido.
 */
export async function listNubankMcpTools(accessToken: string) {
  const client = await createNubankMcpClient(accessToken);
  try {
    return await client.listTools();
  } finally {
    await client.close();
  }
}

/**
 * Executa uma ferramenta no servidor MCP do Nubank.
 * Use somente com nomes e argumentos descobertos via `listNubankMcpTools`.
 */
export async function callNubankMcpTool(
  accessToken: string,
  name: string,
  args: Record<string, unknown> = {}
) {
  const client = await createNubankMcpClient(accessToken);
  try {
    return await client.callTool({ name, arguments: args });
  } finally {
    await client.close();
  }
}
