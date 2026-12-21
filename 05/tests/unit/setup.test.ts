import { describe, expect, it } from "vitest";

// 1단계 확인용: Vitest와 "@/..." 경로 별칭이 동작하는지 검사한다.
describe("test setup", () => {
  it("resolves the @ alias", async () => {
    const db = await import("@/lib/db");
    expect(typeof db.getDb).toBe("function");
  });
});
