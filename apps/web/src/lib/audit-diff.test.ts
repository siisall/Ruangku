import { describe, expect, it } from "vitest";
import { auditChanges, formatAuditValue, normalizeAuditValue } from "./audit-diff";

describe("auditChanges", () => {
  it("hanya menampilkan field yang berubah dan mengabaikan field pembukuan", () => {
    const before = { _id: "1", name: "Rute Utara", capacity: 40, updatedAt: "a", stops: [] };
    const after = {
      _id: "1",
      name: "Rute Utara",
      capacity: 45,
      updatedAt: "b",
      stops: [{ name: "X" }],
    };
    expect(auditChanges(before, after)).toEqual([
      { field: "capacity", before: 40, after: 45 },
      { field: "stops", before: [], after: [{ name: "X" }] },
    ]);
  });

  it("menampilkan semua field saat create atau delete", () => {
    expect(auditChanges(null, { name: "A", createdBy: "u" })).toEqual([
      { field: "name", before: undefined, after: "A" },
    ]);
    expect(auditChanges({ name: "A" }, null)).toEqual([
      { field: "name", before: "A", after: undefined },
    ]);
  });

  it("menangani snapshot kosong dan non-objek", () => {
    expect(auditChanges(null, null)).toEqual([]);
    expect(auditChanges(undefined, 3)).toEqual([{ field: "value", before: null, after: 3 }]);
  });
});

describe("formatAuditValue", () => {
  it("menampilkan nilai kosong sebagai tanda hubung dan objek sebagai JSON", () => {
    expect(formatAuditValue(undefined)).toBe("–");
    expect(formatAuditValue("")).toBe("–");
    expect(formatAuditValue(false)).toBe("false");
    expect(formatAuditValue({ a: 1 })).toBe('{"a":1}');
  });
});

// Cara ObjectId lama disimpan: field internalnya, masing-masing 3 byte.
const legacyId = { i0: 0x6aef04, i1: 0x09d7d9, i2: 0x29adff, i3: 0x6ce32a };

describe("legacy ObjectId snapshots", () => {
  it("membaca kembali bagian id yang tersimpan sebagai hex id", () => {
    expect(normalizeAuditValue(legacyId)).toBe("6aef0409d7d929adff6ce32a");
    expect(formatAuditValue(legacyId)).toBe("6aef0409d7d929adff6ce32a");
    expect(formatAuditValue([legacyId])).toBe('["6aef0409d7d929adff6ce32a"]');
  });

  it("membandingkan id lama dengan id yang sama dalam format string", () => {
    expect(
      auditChanges(
        { ownerUserId: legacyId, status: "pending_approval" },
        { ownerUserId: "6aef0409d7d929adff6ce32a", status: "active" },
      ),
    ).toEqual([{ field: "status", before: "pending_approval", after: "active" }]);
  });

  it("membiarkan objek yang mirip apa adanya", () => {
    expect(normalizeAuditValue({ i0: 1, i1: 2 })).toEqual({ i0: 1, i1: 2 });
    expect(normalizeAuditValue({ i0: 1, i1: 2, i2: 3, i3: "x" })).toEqual({
      i0: 1,
      i1: 2,
      i2: 3,
      i3: "x",
    });
  });
});
