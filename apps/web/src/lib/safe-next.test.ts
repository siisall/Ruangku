import { describe, expect, it } from "vitest";
import { currentNextPath, loginHref, safeNextPath } from "./safe-next";

describe("safeNextPath", () => {
  it("mempertahankan query string dan hash dari path relatif", () => {
    expect(safeNextPath("/admin-transfer?token=abc123")).toBe("/admin-transfer?token=abc123");
    expect(safeNextPath("/app/fees?checkout=success#top")).toBe("/app/fees?checkout=success#top");
    expect(safeNextPath("/app")).toBe("/app");
  });

  it("menolak apa pun yang bisa keluar dari origin", () => {
    for (const bad of [
      "https://evil.example/x",
      "//evil.example/x",
      "/\\evil.example",
      "\\\\evil.example",
      "javascript:alert(1)",
      "app/fees",
      "/\tevil",
      "",
      null,
      undefined,
    ]) {
      expect(safeNextPath(bad)).toBeNull();
    }
  });
});

describe("loginHref", () => {
  it("mempertahankan tautan bertoken bolak-balik lewat ?next=", () => {
    const here = currentNextPath({ pathname: "/admin-transfer", search: "?token=a%2Bb", hash: "" });
    const href = loginHref(here);
    expect(href).toBe("/login?next=%2Fadmin-transfer%3Ftoken%3Da%252Bb");
    const next = new URL(href, "https://ruangku.test").searchParams.get("next");
    expect(safeNextPath(next)).toBe("/admin-transfer?token=a%2Bb");
  });

  it("kembali ke /login biasa untuk target yang tidak aman", () => {
    expect(loginHref("//evil.example")).toBe("/login");
  });
});
