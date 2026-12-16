"use client";

import { useEffect, useState } from "react";
import { Loader2, LogIn, Plug, RefreshCw, Unplug } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

interface McpTool {
  name: string;
  description?: string;
}

interface McpTestResponse {
  status: "connected" | "missing_token" | "connection_error";
  serverUrl: string;
  tokenSource?: "database" | "env" | null;
  scope?: string | null;
  tokenExpiresAt?: string | null;
  message?: string;
  error?: string;
  tools?: McpTool[];
  oauthMetadata?: unknown;
}

const statusLabel: Record<McpTestResponse["status"], string> = {
  connected: "Conectado",
  missing_token: "Não conectado",
  connection_error: "Erro na conexão",
};

const statusVariant: Record<
  McpTestResponse["status"],
  "default" | "secondary" | "destructive"
> = {
  connected: "default",
  missing_token: "secondary",
  connection_error: "destructive",
};

export default function ConexoesPage() {
  const [loading, setLoading] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [result, setResult] = useState<McpTestResponse | null>(null);
  const [banner, setBanner] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  async function runConnectionCheck() {
    setLoading(true);
    try {
      const response = await fetch("/api/mcp/nubank");
      const data = (await response.json()) as McpTestResponse;
      setResult(data);
    } catch (err) {
      setBanner({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Erro ao chamar /api/mcp/nubank",
      });
    } finally {
      setLoading(false);
    }
  }

  async function handleDisconnect() {
    setDisconnecting(true);
    try {
      const response = await fetch("/api/mcp/nubank", { method: "DELETE" });
      if (!response.ok) {
        throw new Error("Não foi possível remover a conexão.");
      }
      setBanner({
        type: "success",
        text: "Conexão removida do banco com sucesso.",
      });
      await runConnectionCheck();
    } catch (err) {
      setBanner({
        type: "error",
        text: err instanceof Error ? err.message : "Erro ao desconectar.",
      });
    } finally {
      setDisconnecting(false);
    }
  }

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const connected = params.get("connected");
    const error = params.get("error");

    if (connected !== "1" && !error) {
      return;
    }

    window.history.replaceState({}, "", "/conexoes");

    let cancelled = false;

    async function handleOAuthReturn() {
      if (connected === "1") {
        setLoading(true);
        try {
          const response = await fetch("/api/mcp/nubank");
          const data = (await response.json()) as McpTestResponse;
          if (!cancelled) {
            setResult(data);
            setBanner({
              type: "success",
              text: "Conta Nubank autenticada! Token salvo na Neon com escopo somente leitura (agent:read).",
            });
          }
        } catch (err) {
          if (!cancelled) {
            setBanner({
              type: "error",
              text:
                err instanceof Error
                  ? err.message
                  : "Erro ao verificar a conexão após o login.",
            });
          }
        } finally {
          if (!cancelled) {
            setLoading(false);
          }
        }
      } else if (error) {
        await Promise.resolve();
        if (!cancelled) {
          setBanner({
            type: "error",
            text: error,
          });
        }
      }
    }

    void handleOAuthReturn();

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Conexões</h1>
        <p className="text-sm text-muted-foreground">
          Conecte sua conta Nubank via OAuth 2.0 + PKCE (somente leitura) e
          inspecione as ferramentas expostas pelo servidor MCP.
        </p>
      </div>

      {banner && (
        <div
          className={
            banner.type === "success"
              ? "rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-700 dark:text-emerald-300"
              : "rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive"
          }
        >
          {banner.text}
        </div>
      )}

      <Card>
        <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted">
              <Plug className="size-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle>Nubank MCP</CardTitle>
                {result && (
                  <Badge variant={statusVariant[result.status]}>
                    {statusLabel[result.status]}
                  </Badge>
                )}
                {result?.scope && (
                  <Badge variant="outline">{result.scope}</Badge>
                )}
              </div>
              <CardDescription className="mt-1">
                Endpoint: <code>https://mcp.nubank.com.br/mcp</code>
              </CardDescription>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Usa link nativo <a> pois /api/mcp/nubank/login responde com redirect externo */}
            <a
              href="/api/mcp/nubank/login"
              className={buttonVariants({ size: "sm" })}
            >
              <LogIn className="size-4" />
              {result?.status === "connected"
                ? "Reconectar conta Nubank"
                : "Conectar conta Nubank"}
            </a>

            <Button
              onClick={runConnectionCheck}
              disabled={loading}
              variant="outline"
              size="sm"
            >
              {loading ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <RefreshCw className="size-4" />
              )}
              Testar conexão
            </Button>

            {result?.tokenSource === "database" && (
              <Button
                onClick={handleDisconnect}
                disabled={disconnecting}
                variant="ghost"
                size="sm"
              >
                {disconnecting ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Unplug className="size-4" />
                )}
                Desconectar
              </Button>
            )}
          </div>
        </CardHeader>

        <CardContent className="flex flex-col gap-4">
          <p className="text-sm text-muted-foreground">
            Ao clicar em <strong>Conectar conta Nubank</strong>, o app registra
            um cliente OAuth dinâmico no Nubank, solicita apenas permissão de
            leitura (<code>agent:read</code>) usando PKCE (<code>S256</code>) e
            salva o token na tabela <code>mcp_connections</code> da Neon.
          </p>

          {result?.tools && result.tools.length > 0 && (
            <div className="flex flex-col gap-2">
              <h2 className="text-sm font-medium">
                Ferramentas disponíveis ({result.tools.length})
              </h2>
              <div className="grid gap-2 sm:grid-cols-2">
                {result.tools.map((tool) => (
                  <div
                    key={tool.name}
                    className="rounded-lg border border-border p-3"
                  >
                    <p className="font-mono text-xs font-medium">{tool.name}</p>
                    {tool.description && (
                      <p className="mt-1 text-xs text-muted-foreground">
                        {tool.description}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {result && (
            <details className="rounded-lg border border-border bg-muted/50">
              <summary className="cursor-pointer px-3 py-2 text-xs font-medium text-muted-foreground">
                Ver resposta JSON completa
              </summary>
              <pre className="max-h-96 overflow-auto border-t border-border p-4 text-xs leading-relaxed">
                {JSON.stringify(result, null, 2)}
              </pre>
            </details>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
