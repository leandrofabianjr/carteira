import {
  boolean,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

export const accountTypeEnum = pgEnum("account_type", [
  "checking",
  "credit_card",
  "investment",
  "cash",
]);

export const transactionTypeEnum = pgEnum("transaction_type", [
  "income",
  "expense",
  "transfer",
]);

export const billStatusEnum = pgEnum("bill_status", [
  "open",
  "closed",
  "future",
]);

export const accounts = pgTable(
  "accounts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: text("name").notNull(),
    institution: text("institution").notNull().default("nubank"),
    provider: text("provider").notNull().default("nubank"),
    providerAccountId: text("provider_account_id"),
    product: text("product"),
    status: text("status"),
    type: accountTypeEnum("type").notNull().default("checking"),
    currency: text("currency").notNull().default("BRL"),
    balanceCents: integer("balance_cents").notNull().default(0),
    availableBalanceCents: integer("available_balance_cents"),
    reservedBalanceCents: integer("reserved_balance_cents"),
    onHoldBalanceCents: integer("on_hold_balance_cents"),
    totalLimitCents: integer("total_limit_cents"),
    chosenLimitCents: integer("chosen_limit_cents"),
    usedLimitCents: integer("used_limit_cents"),
    overdrawn: boolean("overdrawn"),
    balanceAsOf: timestamp("balance_as_of", { withTimezone: true }),
    rawData: jsonb("raw_data"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("accounts_provider_account_id_idx").on(
      table.provider,
      table.providerAccountId
    ),
  ]
);

export const categories = pgTable("categories", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull().unique(),
  type: transactionTypeEnum("type").notNull().default("expense"),
  color: text("color"),
  source: text("source").notNull().default("manual"),
  originalLabel: text("original_label"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const transactions = pgTable(
  "transactions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    accountId: uuid("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    categoryId: uuid("category_id").references(() => categories.id, {
      onDelete: "set null",
    }),
    type: transactionTypeEnum("type").notNull(),
    amountCents: integer("amount_cents").notNull(),
    transactionCurrency: text("transaction_currency").notNull().default("BRL"),
    title: text("title"),
    description: text("description").notNull(),
    direction: text("direction"),
    status: text("status"),
    provider: text("provider"),
    providerTransactionId: text("provider_transaction_id"),
    providerType: text("provider_type"),
    counterpartyName: text("counterparty_name"),
    counterpartyType: text("counterparty_type"),
    cardId: text("card_id"),
    cardType: text("card_type"),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull(),
    providerTimestamp: timestamp("provider_timestamp", { withTimezone: true }),
    bookedAt: timestamp("booked_at", { withTimezone: true }),
    competenceAt: timestamp("competence_at", { withTimezone: true }),
    installmentGroupId: text("installment_group_id"),
    installmentNumber: integer("installment_number"),
    installmentTotal: integer("installment_total"),
    source: text("source").notNull().default("manual"),
    rawData: jsonb("raw_data"),
    importedAt: timestamp("imported_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("transactions_provider_tx_id_idx").on(
      table.provider,
      table.providerTransactionId
    ),
  ]
);

export const creditCardBills = pgTable(
  "credit_card_bills",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    accountId: uuid("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    provider: text("provider").notNull().default("nubank"),
    providerBillId: text("provider_bill_id"),
    cycleIndex: integer("cycle_index"),
    status: billStatusEnum("status").notNull(),
    openAt: timestamp("open_at", { withTimezone: true }),
    closeAt: timestamp("close_at", { withTimezone: true }),
    dueAt: timestamp("due_at", { withTimezone: true }),
    effectiveDueAt: timestamp("effective_due_at", { withTimezone: true }),
    amountCents: integer("amount_cents").notNull(),
    minimumPaymentCents: integer("minimum_payment_cents"),
    currency: text("currency").notNull().default("BRL"),
    asOf: timestamp("as_of", { withTimezone: true }),
    rawData: jsonb("raw_data"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("credit_card_bills_account_cycle_idx").on(
      table.accountId,
      table.provider,
      table.cycleIndex
    ),
  ]
);

export const syncCursors = pgTable(
  "sync_cursors",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    accountId: uuid("account_id").references(() => accounts.id, {
      onDelete: "cascade",
    }),
    provider: text("provider").notNull(),
    resource: text("resource").notNull(),
    cursor: text("cursor"),
    status: text("status").notNull().default("idle"),
    errorMessage: text("error_message"),
    lastSyncedAt: timestamp("last_synced_at", { withTimezone: true }),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("sync_cursors_provider_resource_idx").on(
      table.provider,
      table.resource,
      table.accountId
    ),
  ]
);

export const mcpConnections = pgTable("mcp_connections", {
  id: uuid("id").defaultRandom().primaryKey(),
  provider: text("provider").notNull().unique(),
  serverUrl: text("server_url").notNull(),
  clientId: text("client_id"),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  tokenExpiresAt: timestamp("token_expires_at", { withTimezone: true }),
  scope: text("scope"),
  lastSyncedAt: timestamp("last_synced_at", { withTimezone: true }),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export type Account = typeof accounts.$inferSelect;
export type NewAccount = typeof accounts.$inferInsert;
export type Category = typeof categories.$inferSelect;
export type Transaction = typeof transactions.$inferSelect;
export type NewTransaction = typeof transactions.$inferInsert;
export type CreditCardBill = typeof creditCardBills.$inferSelect;
export type NewCreditCardBill = typeof creditCardBills.$inferInsert;
export type SyncCursor = typeof syncCursors.$inferSelect;
export type McpConnection = typeof mcpConnections.$inferSelect;
