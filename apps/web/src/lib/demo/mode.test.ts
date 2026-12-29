import { describe, expect, it } from "vitest";
import { isDemoPage } from "./mode";

describe("isDemoPage", () => {
  it("mencakup halaman yang dilayani sekolah demo dari ujung ke ujung", () => {
    for (const page of [
      "/app",
      "/app/students",
      "/app/students/abc",
      "/app/classes/abc",
      "/app/staff",
      "/app/staff-attendance",
      "/app/gradebook",
      "/platform",
      "/platform/schools",
    ]) {
      expect(isDemoPage(page)).toBe(true);
    }
  });

  it("membiarkan halaman dengan data asli saja tetap memakai API asli", () => {
    for (const page of [
      "/app/fees",
      "/app/payroll",
      "/app/transport",
      "/app/library",
      "/app/hostel",
      "/app/timetable",
      "/app/leave",
      "/app/admissions",
      "/app/my/grades",
      "/app/my/attendance",
      "/app/children/abc",
      "/app/settings",
      "/platform/schools/abc",
      "/platform/users",
    ]) {
      expect(isDemoPage(page)).toBe(false);
    }
  });
});
