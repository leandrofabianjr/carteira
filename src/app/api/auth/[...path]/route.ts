import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";

const handlers = auth.handler();

export const { GET, PUT, PATCH, DELETE } = handlers;

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> }
) {
  const { path } = await context.params;
  if (path[0] === "sign-up") {
    return NextResponse.json(
      { error: "Cadastro de novos usuários desabilitado." },
      { status: 403 }
    );
  }

  return handlers.POST(request, context);
}
