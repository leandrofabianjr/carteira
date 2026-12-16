import { eq, and } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { accounts, creditCardBills, transactions } from "@/db/schema";

const moneyValueSchema = z.union([z.string(), z.number()]);

const balanceSchema = z
  .object({
    id: z.string().min(1),
    type: z.string().optional(),
    product: z.string().optional(),
    status: z.string().optional(),
    available: moneyValueSchema.optional(),
    reserved: moneyValueSchema.optional(),
    "on-hold": moneyValueSchema.optional(),
    total: moneyValueSchema.optional(),
    currency: z.string().optional(),
    "as-of": z.string().optional(),
  })
  .passthrough();

const creditLimitSchema = z
  .object({
    "total-limit": moneyValueSchema.optional(),
    "chosen-limit": moneyValueSchema.optional(),
    used: moneyValueSchema.optional(),
    available: moneyValueSchema.optional(),
    overdrawn: z.boolean().optional(),
    currency: z.string().optional(),
    "as-of": z.string().optional(),
  })
  .passthrough();

const accountTransactionSchema = z
  .object({
    id: z.string().min(1),
    timestamp: z.string().min(1),
    amount: moneyValueSchema,
    currency: z.string().optional(),
    direction: z.string().optional(),
    type: z.string().optional(),
    status: z.string().optional(),
    title: z.string().optional(),
    description: z.string().optional(),
    counterparty: z
      .object({
        "display-name": z.string().optional(),
        type: z.string().optional(),
      })
      .passthrough()
      .optional(),
  })
  .passthrough();

const cardTransactionSchema = z
  .object({
    id: z.string().min(1),
    timestamp: z.string().min(1),
    type: z.string().optional(),
    title: z.string().optional(),
    details: z
      .object({
        status: z.string().optional(),
        amount: z
          .object({
            value: moneyValueSchema,
            currency: z.string().optional(),
          })
          .passthrough()
          .optional(),
        "card-id": z.string().optional(),
        "card-type": z.string().optional(),
      })
      .passthrough()
      .optional(),
  })
  .passthrough();

const billSchema = z
  .object({
    status: z.enum(["open", "closed", "future"]),
    "cycle-index": z.number().int().optional(),
    "open-date": z.string().optional(),
    "close-date": z.string().optional(),
    "due-date": z.string().optional(),
    "effective-due-date": z.string().optional(),
    amount: moneyValueSchema,
    "minimum-payment": moneyValueSchema.optional(),
    currency: z.string().optional(),
    "as-of": z.string().optional(),
  })
  .passthrough();

export const nubankImportPayloadSchema = z.object({
  balances: z.array(balanceSchema).optional().default([]),
  creditLimit: creditLimitSchema.optional().nullable(),
  accountTransactions: z.array(accountTransactionSchema).optional().default([]),
  cardTransactions: z.array(cardTransactionSchema).optional().default([]),
  bills: z.array(billSchema).optional().default([]),
});

export type NubankImportPayload = z.infer<typeof nubankImportPayloadSchema>;

export interface NubankImportResult {
  accountsUpserted: number;
  accountTransactionsUpserted: number;
  cardTransactionsUpserted: number;
  billsUpserted: number;
}

const PROVIDER = "nubank";
const CREDIT_CARD_ACCOUNT_EXTERNAL_ID = "nubank-credit-card";

function toCents(value: string | number | undefined): number | null {
  if (value === undefined || value === null || value === "") {
    return null;
  }
  const normalized =
    typeof value === "string" ? value.trim().replace(",", ".") : value;
  const num = Number(normalized);
  if (!Number.isFinite(num)) {
    return null;
  }
  return Math.round(num * 100);
}

function toDate(value: string | undefined): Date | null {
  if (!value) {
    return null;
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function mapAccountType(
  rawType: string | undefined
): "checking" | "credit_card" | "investment" | "cash" {
  switch (rawType) {
    case "credit":
    case "credit_card":
      return "credit_card";
    case "investment":
    case "savings":
      return "investment";
    case "cash":
      return "cash";
    default:
      return "checking";
  }
}

function mapAccountTxType(
  direction: string | undefined,
  providerType: string | undefined
): "income" | "expense" | "transfer" {
  if (providerType && providerType.includes("set-aside")) {
    return "transfer";
  }
  if (direction === "money-in" || providerType?.endsWith("-in")) {
    return "income";
  }
  if (direction === "money-out" || providerType?.endsWith("-out")) {
    return "expense";
  }
  return "expense";
}

function mapCardTxType(
  providerType: string | undefined
): "income" | "expense" | "transfer" {
  if (providerType === "payment") {
    return "transfer";
  }
  return "expense";
}

export async function importNubankMcpPayload(
  payload: NubankImportPayload
): Promise<NubankImportResult> {
  const db = getDb();
  const now = new Date();

  let accountsUpserted = 0;
  let accountTransactionsUpserted = 0;
  let cardTransactionsUpserted = 0;
  let billsUpserted = 0;

  let primaryCheckingAccountId: string | null = null;
  let creditCardAccountId: string | null = null;

  // 1. Upsert balances / checking accounts
  for (const balance of payload.balances) {
    const accountType = mapAccountType(balance.type);
    const totalCents = toCents(balance.total) ?? toCents(balance.available) ?? 0;

    const [row] = await db
      .insert(accounts)
      .values({
        name: balance.product || "Conta Nubank",
        institution: "nubank",
        provider: PROVIDER,
        providerAccountId: balance.id,
        product: balance.product ?? null,
        status: balance.status ?? null,
        type: accountType,
        currency: balance.currency ?? "BRL",
        balanceCents: totalCents,
        availableBalanceCents: toCents(balance.available),
        reservedBalanceCents: toCents(balance.reserved),
        onHoldBalanceCents: toCents(balance["on-hold"]),
        balanceAsOf: toDate(balance["as-of"]),
        rawData: balance,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [accounts.provider, accounts.providerAccountId],
        set: {
          name: balance.product || "Conta Nubank",
          product: balance.product ?? null,
          status: balance.status ?? null,
          type: accountType,
          currency: balance.currency ?? "BRL",
          balanceCents: totalCents,
          availableBalanceCents: toCents(balance.available),
          reservedBalanceCents: toCents(balance.reserved),
          onHoldBalanceCents: toCents(balance["on-hold"]),
          balanceAsOf: toDate(balance["as-of"]),
          rawData: balance,
          updatedAt: now,
        },
      })
      .returning({ id: accounts.id, type: accounts.type });

    accountsUpserted += 1;

    if (row.type === "checking" && !primaryCheckingAccountId) {
      primaryCheckingAccountId = row.id;
    }
    if (row.type === "credit_card" && !creditCardAccountId) {
      creditCardAccountId = row.id;
    }
  }

  // Ensure checking account exists if accountTransactions are imported without balances
  if (!primaryCheckingAccountId && payload.accountTransactions.length > 0) {
    const [existing] = await db
      .select({ id: accounts.id })
      .from(accounts)
      .where(
        and(eq(accounts.provider, PROVIDER), eq(accounts.type, "checking"))
      )
      .limit(1);

    if (existing) {
      primaryCheckingAccountId = existing.id;
    } else {
      const [created] = await db
        .insert(accounts)
        .values({
          name: "Conta Nubank",
          institution: "nubank",
          provider: PROVIDER,
          providerAccountId: "nubank-checking",
          type: "checking",
          currency: "BRL",
          balanceCents: 0,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: [accounts.provider, accounts.providerAccountId],
          set: { updatedAt: now },
        })
        .returning({ id: accounts.id });
      primaryCheckingAccountId = created.id;
      accountsUpserted += 1;
    }
  }

  // 2. Ensure credit card account exists if creditLimit, cardTransactions or bills are present
  const needsCreditCardAccount =
    Boolean(payload.creditLimit) ||
    payload.cardTransactions.length > 0 ||
    payload.bills.length > 0;

  if (needsCreditCardAccount && !creditCardAccountId) {
    const limit = payload.creditLimit ?? undefined;
    const totalLimitCents = toCents(limit?.["total-limit"]);
    const chosenLimitCents = toCents(limit?.["chosen-limit"]);
    const usedLimitCents = toCents(limit?.used);
    const availableLimitCents = toCents(limit?.available);

    const [cardAccount] = await db
      .insert(accounts)
      .values({
        name: "Cartão Nubank",
        institution: "nubank",
        provider: PROVIDER,
        providerAccountId: CREDIT_CARD_ACCOUNT_EXTERNAL_ID,
        product: "Cartão de Crédito Nubank",
        status: "active",
        type: "credit_card",
        currency: limit?.currency ?? "BRL",
        balanceCents: usedLimitCents ?? 0,
        availableBalanceCents: availableLimitCents,
        totalLimitCents,
        chosenLimitCents,
        usedLimitCents,
        overdrawn: limit?.overdrawn ?? null,
        balanceAsOf: toDate(limit?.["as-of"]),
        rawData: limit ?? null,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [accounts.provider, accounts.providerAccountId],
        set: {
          ...(limit
            ? {
                currency: limit.currency ?? "BRL",
                balanceCents: usedLimitCents ?? 0,
                availableBalanceCents: availableLimitCents,
                totalLimitCents,
                chosenLimitCents,
                usedLimitCents,
                overdrawn: limit.overdrawn ?? null,
                balanceAsOf: toDate(limit["as-of"]),
                rawData: limit,
              }
            : {}),
          updatedAt: now,
        },
      })
      .returning({ id: accounts.id });

    creditCardAccountId = cardAccount.id;
    accountsUpserted += 1;
  }

  // 3. Upsert account transactions
  if (primaryCheckingAccountId) {
    for (const tx of payload.accountTransactions) {
      const amountCents = Math.abs(toCents(tx.amount) ?? 0);
      const occurredAt = toDate(tx.timestamp) ?? now;
      const txType = mapAccountTxType(tx.direction, tx.type);
      const counterpartyName = tx.counterparty?.["display-name"] ?? null;
      const description =
        tx.description || tx.title || counterpartyName || "Movimentação Nubank";

      await db
        .insert(transactions)
        .values({
          accountId: primaryCheckingAccountId,
          type: txType,
          amountCents,
          transactionCurrency: tx.currency ?? "BRL",
          title: tx.title ?? null,
          description,
          direction: tx.direction ?? null,
          status: tx.status ?? null,
          provider: PROVIDER,
          providerTransactionId: tx.id,
          providerType: tx.type ?? null,
          counterpartyName,
          counterpartyType: tx.counterparty?.type ?? null,
          occurredAt,
          providerTimestamp: occurredAt,
          source: "nubank_mcp_import",
          rawData: tx,
          importedAt: now,
        })
        .onConflictDoUpdate({
          target: [transactions.provider, transactions.providerTransactionId],
          set: {
            accountId: primaryCheckingAccountId,
            type: txType,
            amountCents,
            transactionCurrency: tx.currency ?? "BRL",
            title: tx.title ?? null,
            description,
            direction: tx.direction ?? null,
            status: tx.status ?? null,
            providerType: tx.type ?? null,
            counterpartyName,
            counterpartyType: tx.counterparty?.type ?? null,
            occurredAt,
            providerTimestamp: occurredAt,
            rawData: tx,
            importedAt: now,
          },
        });

      accountTransactionsUpserted += 1;
    }
  }

  // 4. Upsert card transactions
  if (creditCardAccountId) {
    for (const tx of payload.cardTransactions) {
      const amountCents = Math.abs(toCents(tx.details?.amount?.value) ?? 0);
      const occurredAt = toDate(tx.timestamp) ?? now;
      const txType = mapCardTxType(tx.type);
      const description = tx.title || "Compra no cartão Nubank";

      await db
        .insert(transactions)
        .values({
          accountId: creditCardAccountId,
          type: txType,
          amountCents,
          transactionCurrency: tx.details?.amount?.currency ?? "BRL",
          title: tx.title ?? null,
          description,
          direction: txType === "transfer" ? "payment" : "money-out",
          status: tx.details?.status ?? null,
          provider: PROVIDER,
          providerTransactionId: tx.id,
          providerType: tx.type ?? null,
          cardId: tx.details?.["card-id"] ?? null,
          cardType: tx.details?.["card-type"] ?? null,
          occurredAt,
          providerTimestamp: occurredAt,
          source: "nubank_mcp_import",
          rawData: tx,
          importedAt: now,
        })
        .onConflictDoUpdate({
          target: [transactions.provider, transactions.providerTransactionId],
          set: {
            accountId: creditCardAccountId,
            type: txType,
            amountCents,
            transactionCurrency: tx.details?.amount?.currency ?? "BRL",
            title: tx.title ?? null,
            description,
            direction: txType === "transfer" ? "payment" : "money-out",
            status: tx.details?.status ?? null,
            providerType: tx.type ?? null,
            cardId: tx.details?.["card-id"] ?? null,
            cardType: tx.details?.["card-type"] ?? null,
            occurredAt,
            providerTimestamp: occurredAt,
            rawData: tx,
            importedAt: now,
          },
        });

      cardTransactionsUpserted += 1;
    }
  }

  // 5. Upsert credit card bills
  if (creditCardAccountId) {
    for (const bill of payload.bills) {
      const amountCents = toCents(bill.amount) ?? 0;
      const minimumPaymentCents = toCents(bill["minimum-payment"]);
      const openAt = toDate(bill["open-date"]);
      const closeAt = toDate(bill["close-date"]);
      const dueAt = toDate(bill["due-date"]);
      const effectiveDueAt = toDate(bill["effective-due-date"]);
      const asOf = toDate(bill["as-of"]);
      const cycleIndex = bill["cycle-index"] ?? null;

      if (cycleIndex !== null) {
        await db
          .insert(creditCardBills)
          .values({
            accountId: creditCardAccountId,
            provider: PROVIDER,
            cycleIndex,
            status: bill.status,
            openAt,
            closeAt,
            dueAt,
            effectiveDueAt,
            amountCents,
            minimumPaymentCents,
            currency: bill.currency ?? "BRL",
            asOf,
            rawData: bill,
            updatedAt: now,
          })
          .onConflictDoUpdate({
            target: [
              creditCardBills.accountId,
              creditCardBills.provider,
              creditCardBills.cycleIndex,
            ],
            set: {
              status: bill.status,
              openAt,
              closeAt,
              dueAt,
              effectiveDueAt,
              amountCents,
              minimumPaymentCents,
              currency: bill.currency ?? "BRL",
              asOf,
              rawData: bill,
              updatedAt: now,
            },
          });
      } else {
        await db.insert(creditCardBills).values({
          accountId: creditCardAccountId,
          provider: PROVIDER,
          status: bill.status,
          openAt,
          closeAt,
          dueAt,
          effectiveDueAt,
          amountCents,
          minimumPaymentCents,
          currency: bill.currency ?? "BRL",
          asOf,
          rawData: bill,
          updatedAt: now,
        });
      }

      billsUpserted += 1;
    }
  }

  return {
    accountsUpserted,
    accountTransactionsUpserted,
    cardTransactionsUpserted,
    billsUpserted,
  };
}
