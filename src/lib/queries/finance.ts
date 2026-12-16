import { desc, eq, gte } from "drizzle-orm";
import { io } from "next/cache";
import { getDb } from "@/db";
import {
  accounts,
  categories,
  creditCardBills,
  transactions,
} from "@/db/schema";

export interface TransactionRow {
  id: string;
  occurredAt: Date;
  description: string;
  title: string | null;
  type: "income" | "expense" | "transfer";
  amountCents: number;
  status: string | null;
  providerType: string | null;
  accountName: string;
  accountType: "checking" | "credit_card" | "investment" | "cash";
  categoryName: string | null;
}

export interface DashboardData {
  configured: boolean;
  checkingBalanceCents: number;
  incomeMonthCents: number;
  expenseMonthCents: number;
  currentBillCents: number;
  currentBillStatus: "open" | "closed" | "future" | null;
  availableLimitCents: number | null;
  recentTransactions: TransactionRow[];
  hasAnyData: boolean;
}

export async function getDashboardData(): Promise<DashboardData> {
  await io();

  if (!process.env.DATABASE_URL) {
    return {
      configured: false,
      checkingBalanceCents: 0,
      incomeMonthCents: 0,
      expenseMonthCents: 0,
      currentBillCents: 0,
      currentBillStatus: null,
      availableLimitCents: null,
      recentTransactions: [],
      hasAnyData: false,
    };
  }

  const db = getDb();

  const startOfMonth = new Date();
  startOfMonth.setDate(1);
  startOfMonth.setHours(0, 0, 0, 0);

  const [allAccounts, monthTxs, recentTxs, bills] = await Promise.all([
    db.select().from(accounts),
    db
      .select({
        type: transactions.type,
        amountCents: transactions.amountCents,
      })
      .from(transactions)
      .where(gte(transactions.occurredAt, startOfMonth)),
    db
      .select({
        id: transactions.id,
        occurredAt: transactions.occurredAt,
        description: transactions.description,
        title: transactions.title,
        type: transactions.type,
        amountCents: transactions.amountCents,
        status: transactions.status,
        providerType: transactions.providerType,
        accountName: accounts.name,
        accountType: accounts.type,
        categoryName: categories.name,
      })
      .from(transactions)
      .innerJoin(accounts, eq(transactions.accountId, accounts.id))
      .leftJoin(categories, eq(transactions.categoryId, categories.id))
      .orderBy(desc(transactions.occurredAt))
      .limit(6),
    db
      .select()
      .from(creditCardBills)
      .orderBy(desc(creditCardBills.dueAt))
      .limit(5),
  ]);

  const checkingBalanceCents = allAccounts
    .filter((a) => a.type === "checking" || a.type === "cash")
    .reduce((sum, a) => sum + (a.availableBalanceCents ?? a.balanceCents), 0);

  const creditAccount = allAccounts.find((a) => a.type === "credit_card");

  const incomeMonthCents = monthTxs
    .filter((t) => t.type === "income")
    .reduce((sum, t) => sum + t.amountCents, 0);

  const expenseMonthCents = monthTxs
    .filter((t) => t.type === "expense")
    .reduce((sum, t) => sum + t.amountCents, 0);

  const openBill = bills.find((b) => b.status === "open") ?? bills[0] ?? null;

  return {
    configured: true,
    checkingBalanceCents,
    incomeMonthCents,
    expenseMonthCents,
    currentBillCents: openBill?.amountCents ?? creditAccount?.usedLimitCents ?? 0,
    currentBillStatus: openBill?.status ?? null,
    availableLimitCents: creditAccount?.availableBalanceCents ?? null,
    recentTransactions: recentTxs,
    hasAnyData:
      allAccounts.length > 0 || recentTxs.length > 0 || bills.length > 0,
  };
}

export async function getTransactionsList(): Promise<TransactionRow[]> {
  await io();

  if (!process.env.DATABASE_URL) {
    return [];
  }

  const db = getDb();

  return db
    .select({
      id: transactions.id,
      occurredAt: transactions.occurredAt,
      description: transactions.description,
      title: transactions.title,
      type: transactions.type,
      amountCents: transactions.amountCents,
      status: transactions.status,
      providerType: transactions.providerType,
      accountName: accounts.name,
      accountType: accounts.type,
      categoryName: categories.name,
    })
    .from(transactions)
    .innerJoin(accounts, eq(transactions.accountId, accounts.id))
    .leftJoin(categories, eq(transactions.categoryId, categories.id))
    .orderBy(desc(transactions.occurredAt))
    .limit(100);
}
