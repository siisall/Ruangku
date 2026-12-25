import { describe, expect, it } from "vitest";
import { expiresIn, formatDuration } from "./token-ttl.js";

describe("formatDuration", () => {
  it("menampilkan jam saat masa berlaku merupakan kelipatan jam penuh", () => {
    expect(formatDuration(60)).toBe("1 jam");
    expect(formatDuration(24 * 60)).toBe("24 jam");
    expect(formatDuration(72 * 60)).toBe("72 jam");
  });

  it("menampilkan menit selain itu", () => {
    expect(formatDuration(30)).toBe("30 menit");
    expect(formatDuration(90)).toBe("90 menit");
    expect(formatDuration(1)).toBe("1 menit");
  });
});

describe("expiresIn", () => {
  it("menambahkan masa berlaku dalam menit", () => {
    expect(expiresIn(60, Date.UTC(2026, 10, 7, 9)).toISOString()).toBe("2026-11-07T10:00:00.000Z");
  });
});
