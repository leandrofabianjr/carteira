import { Suspense } from "react";
import Link from "next/link";
import { Upload } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatCurrency, formatShortDate } from "@/lib/format";
import { getTransactionsList } from "@/lib/queries/finance";

async function TransactionsTable() {
  const rows = await getTransactionsList();

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Data</TableHead>
          <TableHead>Descrição</TableHead>
          <TableHead>Conta</TableHead>
          <TableHead>Categoria</TableHead>
          <TableHead>Status</TableHead>
          <TableHead className="text-right">Valor</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.length === 0 ? (
          <TableRow>
            <TableCell
              colSpan={6}
              className="py-10 text-center text-sm text-muted-foreground"
            >
              Nenhuma transação encontrada.{" "}
              <Link href="/importar" className="underline underline-offset-4">
                Importar dados do Nubank
              </Link>
            </TableCell>
          </TableRow>
        ) : (
          rows.map((tx) => {
            const isIncome = tx.type === "income";
            const isTransfer = tx.type === "transfer";
            return (
              <TableRow key={tx.id}>
                <TableCell className="whitespace-nowrap text-muted-foreground">
                  {formatShortDate(tx.occurredAt)}
                </TableCell>
                <TableCell className="max-w-xs truncate font-medium">
                  {tx.title || tx.description}
                </TableCell>
                <TableCell className="whitespace-nowrap text-muted-foreground">
                  {tx.accountName}
                </TableCell>
                <TableCell>
                  {tx.categoryName ? (
                    <Badge variant="outline">{tx.categoryName}</Badge>
                  ) : (
                    <span className="text-xs text-muted-foreground">—</span>
                  )}
                </TableCell>
                <TableCell>
                  {tx.status ? (
                    <Badge variant="secondary">{tx.status}</Badge>
                  ) : (
                    <span className="text-xs text-muted-foreground">—</span>
                  )}
                </TableCell>
                <TableCell
                  className={
                    isIncome
                      ? "text-right font-medium tabular-nums text-emerald-600 dark:text-emerald-400"
                      : isTransfer
                        ? "text-right font-medium tabular-nums text-muted-foreground"
                        : "text-right font-medium tabular-nums"
                  }
                >
                  {isIncome ? "+" : isTransfer ? "" : "-"}
                  {formatCurrency(tx.amountCents)}
                </TableCell>
              </TableRow>
            );
          })
        )}
      </TableBody>
    </Table>
  );
}

export default function TransacoesPage() {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Transações</h1>
          <p className="text-sm text-muted-foreground">
            Histórico de entradas, saídas e transferências registradas no banco.
          </p>
        </div>
        <Link
          href="/importar"
          className={buttonVariants({ variant: "outline", size: "sm" })}
        >
          <Upload className="size-4" />
          Importar JSON
        </Link>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Movimentações</CardTitle>
          <CardDescription>
            Exibindo as 100 movimentações mais recentes salvas na Neon.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Suspense fallback={<Skeleton className="h-48 w-full" />}>
            <TransactionsTable />
          </Suspense>
        </CardContent>
      </Card>
    </div>
  );
}
