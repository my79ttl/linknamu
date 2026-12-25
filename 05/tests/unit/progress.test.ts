import { describe, expect, it } from "vitest";
import { calcGoalProgress, calcProgress } from "@/lib/domain/progress";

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

describe("calcGoalProgress (PRD P1, B1–B2)", () => {
  it("is 0 without weeks", () => {
    expect(calcGoalProgress([])).toBe(0);
  });

  it("divides the sum of done by the sum of todos (AC-P1-1)", () => {
    expect(calcGoalProgress([{ done: 1, total: 1 }, { done: 0, total: 9 }])).toBe(10);
  });

  it("is 0 when no week has todos, and empty weeks do not lower it (AC-P1-2, AC-P1-17)", () => {
    expect(calcGoalProgress([{ done: 0, total: 0 }])).toBe(0);
    expect(calcGoalProgress([{ done: 0, total: 0 }, { done: 2, total: 2 }])).toBe(100);
  });

  it("rounds once, after summing", () => {
    // 1/9 = 11.1% (주별 반올림 13%, 0% 평균이면 7)
    expect(calcGoalProgress([{ done: 1, total: 8 }, { done: 0, total: 1 }])).toBe(11);
  });

  it("rejects invalid counts", () => {
    expect(() => calcGoalProgress([{ done: 2, total: 1 }])).toThrow(RangeError);
    expect(() => calcGoalProgress([{ done: 1, total: 1 }, { done: -1, total: 0 }])).toThrow(RangeError);
  });
});
