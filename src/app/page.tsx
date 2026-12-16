import { Suspense } from "react";
import Link from "next/link";
import {
  ArrowDownLeft,
  ArrowUpRight,
  CreditCard,
  Upload,
  Wallet,
} from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { buttonVariants } from "@/components/ui/button";
import { formatCurrency, formatShortDate } from "@/lib/format";
import { getDashboardData } from "@/lib/queries/finance";

function DashboardSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Card key={i} size="sm">
            <CardHeader className="pb-1">
              <Skeleton className="h-4 w-24" />
            </CardHeader>
            <CardContent>
              <Skeleton className="h-7 w-32" />
              <Skeleton className="mt-2 h-3 w-28" />
            </CardContent>
          </Card>
        ))}
      </div>
      <Card>
        <CardContent className="py-10">
          <Skeleton className="h-32 w-full" />
        </CardContent>
      </Card>
    </div>
  );
}

async function DashboardContent() {
  const data = await getDashboardData();

  const billLabel =
    data.currentBillStatus === "open"
      ? "Fatura aberta"
      : data.currentBillStatus === "closed"
        ? "Última fatura fechada"
        : data.availableLimitCents !== null
          ? `Limite disp.: ${formatCurrency(data.availableLimitCents)}`
          : "Cartões de crédito";

  const summaryCards = [
    {
      title: "Saldo disponível",
      value: formatCurrency(data.checkingBalanceCents),
      description: "Contas correntes e caixa",
      icon: Wallet,
    },
    {
      title: "Receitas no mês",
      value: formatCurrency(data.incomeMonthCents),
      description: "Entradas registradas",
      icon: ArrowDownLeft,
    },
    {
      title: "Despesas no mês",
      value: formatCurrency(data.expenseMonthCents),
      description: "Saídas registradas",
      icon: ArrowUpRight,
    },
    {
      title: "Fatura atual",
      value: formatCurrency(data.currentBillCents),
      description: billLabel,
      icon: CreditCard,
    },
  ];

  return (
    <>
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {summaryCards.map((item) => {
          const Icon = item.icon;
          return (
            <Card key={item.title} size="sm">
              <CardHeader className="flex flex-row items-center justify-between pb-1">
                <CardTitle className="text-sm font-medium text-muted-foreground">
                  {item.title}
                </CardTitle>
                <Icon className="size-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-semibold tabular-nums">
                  {item.value}
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {item.description}
                </p>
              </CardContent>
            </Card>
          );
        })}
      </section>

      <section className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <div>
                <CardTitle>Transações recentes</CardTitle>
                <CardDescription>
                  Últimas movimentações registradas na Neon.
                </CardDescription>
              </div>
              <Link
                href="/transacoes"
                className={buttonVariants({ variant: "ghost", size: "sm" })}
              >
                Ver todas
              </Link>
            </div>
          </CardHeader>
          <CardContent>
            {data.recentTransactions.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-border px-6 py-10 text-center">
                <div>
                  <p className="text-sm font-medium">Nenhuma transação ainda</p>
                  <p className="mt-1 max-w-sm text-xs text-muted-foreground">
                    Importe o JSON do MCP do Nubank para preencher seu saldo,
                    transações e faturas automaticamente.
                  </p>
                </div>
                <Link
                  href="/importar"
                  className={buttonVariants({ variant: "outline", size: "sm" })}
                >
                  <Upload className="size-4" />
                  Importar dados
                </Link>
              </div>
            ) : (
              <div className="divide-y divide-border">
                {data.recentTransactions.map((tx) => {
                  const isIncome = tx.type === "income";
                  const isTransfer = tx.type === "transfer";
                  return (
                    <div
                      key={tx.id}
                      className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">
                          {tx.title || tx.description}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          {formatShortDate(tx.occurredAt)} · {tx.accountName}
                          {tx.categoryName ? ` · ${tx.categoryName}` : ""}
                        </p>
                      </div>
                      <span
                        className={
                          isIncome
                            ? "shrink-0 text-sm font-medium tabular-nums text-emerald-600 dark:text-emerald-400"
                            : isTransfer
                              ? "shrink-0 text-sm font-medium tabular-nums text-muted-foreground"
                              : "shrink-0 text-sm font-medium tabular-nums"
                        }
                      >
                        {isIncome ? "+" : isTransfer ? "" : "-"}
                        {formatCurrency(tx.amountCents)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Integrações</CardTitle>
            <CardDescription>Status das fontes de dados</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <div className="flex items-center justify-between rounded-lg border border-border p-3">
              <div>
                <p className="text-sm font-medium">Importador Nubank</p>
                <p className="text-xs text-muted-foreground">
                  JSON do ChatGPT MCP
                </p>
              </div>
              <Badge variant={data.hasAnyData ? "default" : "secondary"}>
                {data.hasAnyData ? "Ativo" : "Pronto"}
              </Badge>
            </div>

            <div className="flex items-center justify-between rounded-lg border border-border p-3">
              <div>
                <p className="text-sm font-medium">Neon PostgreSQL</p>
                <p className="text-xs text-muted-foreground">Drizzle ORM</p>
              </div>
              <Badge variant={data.configured ? "default" : "outline"}>
                {data.configured ? "Conectado" : "Configurar"}
              </Badge>
            </div>
          </CardContent>
        </Card>
      </section>
    </>
  );
}

export default function Home() {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Visão geral</h1>
          <p className="text-sm text-muted-foreground">
            Resumo das suas contas, movimentações e integrações.
          </p>
        </div>
        <Link
          href="/importar"
          className={buttonVariants({ variant: "outline", size: "sm" })}
        >
          <Upload className="size-4" />
          Importar do Nubank
        </Link>
      </div>

      <Suspense fallback={<DashboardSkeleton />}>
        <DashboardContent />
      </Suspense>
    </div>
  );
}
