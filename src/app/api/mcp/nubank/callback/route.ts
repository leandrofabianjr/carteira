import { NextRequest, NextResponse } from "next/server";
import {
  exchangeCodeForToken,
  getNubankAuthMetadata,
  OAUTH_COOKIES,
  saveNubankConnection,
} from "@/lib/mcp/nubank-oauth";

function clearOAuthCookies(response: NextResponse) {
  for (const name of Object.values(OAUTH_COOKIES)) {
    response.cookies.delete(name);
  }
}

function redirectWithError(origin: string, message: string): NextResponse {
  const response = NextResponse.redirect(
    new URL(`/conexoes?error=${encodeURIComponent(message)}`, origin)
  );
  clearOAuthCookies(response);
  return response;
}

export async function GET(request: NextRequest) {
  const origin = request.nextUrl.origin;
  const searchParams = request.nextUrl.searchParams;

  const oauthError = searchParams.get("error");
  if (oauthError) {
    const description = searchParams.get("error_description") ?? oauthError;
    return redirectWithError(origin, description);
  }

  const code = searchParams.get("code");
  const state = searchParams.get("state");

  const storedState = request.cookies.get(OAUTH_COOKIES.state)?.value;
  const codeVerifier = request.cookies.get(OAUTH_COOKIES.verifier)?.value;
  const clientId = request.cookies.get(OAUTH_COOKIES.clientId)?.value;
  const redirectUri = request.cookies.get(OAUTH_COOKIES.redirectUri)?.value;

  if (!code || !state || !storedState || state !== storedState) {
    return redirectWithError(
      origin,
      "Estado OAuth inválido ou expirado. Tente conectar novamente."
    );
  }

  if (!codeVerifier || !clientId || !redirectUri) {
    return redirectWithError(
      origin,
      "Sessão PKCE incompleta. Tente conectar novamente."
    );
  }

  try {
    const metadata = await getNubankAuthMetadata();
    const token = await exchangeCodeForToken({
      tokenEndpoint: metadata.token_endpoint,
      code,
      codeVerifier,
      clientId,
      redirectUri,
    });

    await saveNubankConnection({
      clientId,
      accessToken: token.access_token,
      refreshToken: token.refresh_token,
      expiresIn: token.expires_in,
      scope: token.scope,
    });

    const response = NextResponse.redirect(
      new URL("/conexoes?connected=1", origin)
    );
    clearOAuthCookies(response);
    return response;
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Erro ao finalizar autenticação.";
    return redirectWithError(origin, message);
  }
}
