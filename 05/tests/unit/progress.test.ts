import { describe, expect, it } from "vitest";
import { calcProgress } from "@/lib/domain/progress";

describe("calcProgress (PRD 4.6)", () => {
  it("is 0 when there are no todos", () => {
    expect(calcProgress(0, 0)).toBe(0);
  });

  it("rounds to the nearest integer", () => {
    expect(calcProgress(1, 3)).toBe(33);
    expect(calcProgress(2, 3)).toBe(67);
    expect(calcProgress(1, 8)).toBe(13); // 12.5 → 13
  });

  it("covers 0% and 100%", () => {
    expect(calcProgress(0, 5)).toBe(0);
    expect(calcProgress(5, 5)).toBe(100);
  });

  it.each([
    [-1, 3],
    [4, 3],
    [1.5, 3],
    [1, -2],
  ])("rejects invalid counts (%s, %s)", (done, total) => {
    expect(() => calcProgress(done, total)).toThrow(RangeError);
  });
});
