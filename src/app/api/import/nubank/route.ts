import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";
import {
  importNubankMcpPayload,
  nubankImportPayloadSchema,
} from "@/lib/import/nubank-mcp";

export async function POST(request: NextRequest) {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: "JSON inválido. Verifique o formato antes de importar." },
      { status: 400 }
    );
  }

  const parsed = nubankImportPayloadSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Estrutura do JSON incompatível com o importador.",
        issues: parsed.error.issues,
      },
      { status: 400 }
    );
  }

  const hasAnyData =
    parsed.data.balances.length > 0 ||
    Boolean(parsed.data.creditLimit) ||
    parsed.data.accountTransactions.length > 0 ||
    parsed.data.cardTransactions.length > 0 ||
    parsed.data.bills.length > 0;

  if (!hasAnyData) {
    return NextResponse.json(
      {
        error:
          "Nenhum dado encontrado no JSON. Inclua ao menos uma das chaves: balances, creditLimit, accountTransactions, cardTransactions ou bills.",
      },
      { status: 400 }
    );
  }

  try {
    const summary = await importNubankMcpPayload(parsed.data);
    return NextResponse.json({
      status: "ok",
      summary,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Erro ao salvar os dados na Neon.",
      },
      { status: 500 }
    );
  }
}
