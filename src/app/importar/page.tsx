"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, Copy, Loader2, Upload } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

const CHATGPT_PROMPT = `Use o plugin/MCP do Nubank para consultar meus dados e devolva APENAS um bloco JSON válido (sem texto extra antes ou depois) exatamente nesta estrutura:

{
  "balances": [
    // itens retornados pela consulta de saldo das contas (com id, type, product, status, available, reserved, on-hold, total, currency, as-of)
  ],
  "creditLimit": {
    // objeto retornado pela consulta de limite do cartão (total-limit, chosen-limit, used, available, overdrawn, currency, as-of)
  },
  "accountTransactions": [
    // transações do extrato da conta (com id, timestamp, amount, currency, direction, type, status, title, description, counterparty)
  ],
  "cardTransactions": [
    // compras e movimentações do cartão (com id, timestamp, type, title, details)
  ],
  "bills": [
    // faturas retornadas (com status, cycle-index, open-date, close-date, due-date, effective-due-date, amount, minimum-payment, currency, as-of)
  ]
}

Regras:
- Preserve os IDs e nomes de campos originais do MCP do Nubank.
- Não inclua CPF, agência, conta ou número de cartão.
- Se alguma consulta não tiver dados, envie [] (ou null para creditLimit).`;

interface ImportSummary {
  accountsUpserted: number;
  accountTransactionsUpserted: number;
  cardTransactionsUpserted: number;
  billsUpserted: number;
}

export default function ImportarPage() {
  const [jsonText, setJsonText] = useState("");
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(false);
  const [summary, setSummary] = useState<ImportSummary | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleCopyPrompt() {
    try {
      await navigator.clipboard.writeText(CHATGPT_PROMPT);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Não foi possível copiar automaticamente. Selecione o texto manualmente.");
    }
  }

  async function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setJsonText(text);
    setError(null);
    setSummary(null);
  }

  async function handleImport() {
    setError(null);
    setSummary(null);

    if (!jsonText.trim()) {
      setError("Cole o JSON retornado pelo ChatGPT ou selecione um arquivo .json.");
      return;
    }

    let parsed: unknown;
    try {
      // Remove cercas markdown ```json ... ``` caso o usuário copie com elas
      const cleaned = jsonText
        .trim()
        .replace(/^```(?:json)?\s*/i, "")
        .replace(/\s*```$/, "");
      parsed = JSON.parse(cleaned);
    } catch {
      setError("O texto não é um JSON válido. Confira se copiou o bloco completo.");
      return;
    }

    setLoading(true);
    try {
      const response = await fetch("/api/import/nubank", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed),
      });

      const data = (await response.json()) as {
        status?: string;
        summary?: ImportSummary;
        error?: string;
      };

      if (!response.ok || !data.summary) {
        setError(data.error ?? "Erro ao importar dados.");
        return;
      }

      setSummary(data.summary);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Erro ao enviar os dados."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          Importar do Nubank
        </h1>
        <p className="text-sm text-muted-foreground">
          Use o ChatGPT conectado ao MCP do Nubank para gerar o JSON e importe
          aqui com upsert idempotente na Neon (sem duplicar registros).
        </p>
      </div>

      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <CardTitle>1. Copie o prompt para o ChatGPT</CardTitle>
            <CardDescription className="mt-1">
              Envie no ChatGPT onde o plugin do Nubank já está conectado.
            </CardDescription>
          </div>
          <Button onClick={handleCopyPrompt} variant="outline" size="sm">
            {copied ? (
              <>
                <Check className="size-4" />
                Copiado
              </>
            ) : (
              <>
                <Copy className="size-4" />
                Copiar prompt
              </>
            )}
          </Button>
        </CardHeader>
        <CardContent>
          <pre className="max-h-60 overflow-auto rounded-lg border border-border bg-muted/50 p-4 text-xs leading-relaxed whitespace-pre-wrap">
            {CHATGPT_PROMPT}
          </pre>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>2. Cole ou envie o JSON retornado</CardTitle>
          <CardDescription>
            Você pode colar o bloco direto do ChatGPT (mesmo com{" "}
            <code>```json</code>) ou enviar um arquivo <code>.json</code>.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <label className={buttonVariants({ variant: "outline", size: "sm" })}>
              <Upload className="size-4" />
              Selecionar arquivo .json
              <input
                type="file"
                accept=".json,application/json"
                onChange={handleFileChange}
                className="sr-only"
              />
            </label>
            {jsonText.trim() && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setJsonText("");
                  setError(null);
                  setSummary(null);
                }}
              >
                Limpar
              </Button>
            )}
          </div>

          <textarea
            value={jsonText}
            onChange={(e) => setJsonText(e.target.value)}
            placeholder='{ "balances": [...], "creditLimit": {...}, "accountTransactions": [...], "cardTransactions": [...], "bills": [...] }'
            rows={12}
            className="w-full rounded-lg border border-input bg-background px-3 py-2 font-mono text-xs leading-relaxed outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
          />

          {error && (
            <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
              {error}
            </div>
          )}

          {summary && (
            <div className="flex flex-col gap-3 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-800 dark:text-emerald-200">
              <p className="font-medium">Importação concluída!</p>
              <ul className="grid gap-1 text-xs sm:grid-cols-2">
                <li>Contas atualizadas: {summary.accountsUpserted}</li>
                <li>
                  Transações da conta: {summary.accountTransactionsUpserted}
                </li>
                <li>
                  Transações do cartão: {summary.cardTransactionsUpserted}
                </li>
                <li>Faturas atualizadas: {summary.billsUpserted}</li>
              </ul>
              <div className="flex flex-wrap gap-2 pt-1">
                <Link
                  href="/"
                  className={buttonVariants({ size: "sm" })}
                >
                  Ver visão geral
                </Link>
                <Link
                  href="/transacoes"
                  className={buttonVariants({ variant: "outline", size: "sm" })}
                >
                  Ver transações
                </Link>
              </div>
            </div>
          )}

          <div>
            <Button onClick={handleImport} disabled={loading}>
              {loading ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Upload className="size-4" />
              )}
              Importar dados
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
