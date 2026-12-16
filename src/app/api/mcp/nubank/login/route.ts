import { NextRequest, NextResponse } from "next/server";
import { getNubankMcpUrl } from "@/lib/mcp/nubank";
import {
  generateCodeChallenge,
  generateCodeVerifier,
  generateState,
  getNubankAuthMetadata,
  getRedirectUri,
  NUBANK_OAUTH_SCOPE,
  OAUTH_COOKIES,
  registerNubankOAuthClient,
} from "@/lib/mcp/nubank-oauth";

export async function GET(request: NextRequest) {
  const origin = request.nextUrl.origin;
  const redirectUri = getRedirectUri(origin);

  try {
    const metadata = await getNubankAuthMetadata();

    if (!metadata.registration_endpoint) {
      return NextResponse.redirect(
        new URL(
          `/conexoes?error=${encodeURIComponent(
            "O servidor do Nubank não informou registration_endpoint."
          )}`,
          origin
        )
      );
    }

    const clientId = await registerNubankOAuthClient(
      metadata.registration_endpoint,
      redirectUri
    );

    const state = generateState();
    const codeVerifier = generateCodeVerifier();
    const codeChallenge = generateCodeChallenge(codeVerifier);

    const authUrl = new URL(metadata.authorization_endpoint);
    authUrl.searchParams.set("response_type", "code");
    authUrl.searchParams.set("client_id", clientId);
    authUrl.searchParams.set("redirect_uri", redirectUri);
    authUrl.searchParams.set("scope", NUBANK_OAUTH_SCOPE);
    authUrl.searchParams.set("state", state);
    authUrl.searchParams.set("code_challenge", codeChallenge);
    authUrl.searchParams.set("code_challenge_method", "S256");
    authUrl.searchParams.set("resource", getNubankMcpUrl());

    const response = NextResponse.redirect(authUrl);
    const cookieOptions = {
      httpOnly: true,
      sameSite: "lax" as const,
      secure: request.nextUrl.protocol === "https:",
      path: "/",
      maxAge: 600,
    };

    response.cookies.set(OAUTH_COOKIES.state, state, cookieOptions);
    response.cookies.set(OAUTH_COOKIES.verifier, codeVerifier, cookieOptions);
    response.cookies.set(OAUTH_COOKIES.clientId, clientId, cookieOptions);
    response.cookies.set(OAUTH_COOKIES.redirectUri, redirectUri, cookieOptions);

    return response;
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Erro ao iniciar login OAuth.";
    return NextResponse.redirect(
      new URL(`/conexoes?error=${encodeURIComponent(message)}`, origin)
    );
  }
}
