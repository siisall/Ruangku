import { describe, expect, it } from "vitest";
import {
  buildAuthorizeUrl,
  createPkceVerifier,
  oauthRedirectUri,
  resolveOAuthOrigin,
} from "./oauth-urls.js";

describe("oauth urls", () => {
  it("membuat URL otorisasi Google dengan PKCE", () => {
    const { verifier, challenge } = createPkceVerifier();
    expect(verifier.length).toBeGreaterThan(20);
    expect(challenge).not.toBe(verifier);
    const url = new URL(
      buildAuthorizeUrl({
        provider: "google",
        clientId: "client",
        redirectUri: oauthRedirectUri("http://localhost:3000", "google"),
        state: "state",
        challenge,
      }),
    );
    expect(url.origin).toBe("https://accounts.google.com");
    expect(url.searchParams.get("code_challenge")).toBe(challenge);
    expect(url.searchParams.get("redirect_uri")).toBe(
      "http://localhost:3000/api/v1/auth/oauth/google/callback",
    );
  });

  it("membuat URL otorisasi Facebook", () => {
    const url = new URL(
      buildAuthorizeUrl({
        provider: "facebook",
        clientId: "fb",
        redirectUri: oauthRedirectUri("https://ruangku.id/", "facebook"),
        state: "abc",
        challenge: "unused",
      }),
    );
    expect(url.hostname).toBe("www.facebook.com");
    expect(url.searchParams.get("redirect_uri")).toBe(
      "https://ruangku.id/api/v1/auth/oauth/facebook/callback",
    );
    expect(url.searchParams.get("scope")).toBe("email,public_profile");
  });

  it("mempertahankan localhost dan host produksi, serta menolak origin lain", () => {
    expect(resolveOAuthOrigin("http://localhost:3000", "https://ruangku.id")).toBe(
      "http://localhost:3000",
    );
    expect(resolveOAuthOrigin("https://ruangku.id/login", "http://localhost:3000")).toBe(
      "https://ruangku.id",
    );
    expect(resolveOAuthOrigin("https://evil.example", "http://localhost:3000")).toBe(
      "http://localhost:3000",
    );
    expect(resolveOAuthOrigin(undefined, "https://ruangku.id/")).toBe("https://ruangku.id");
  });
});
