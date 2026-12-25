import { describe, expect, it } from "vitest";
import { carryOverDate, defaultCarryTarget, isCarryCandidate } from "@/lib/domain/carryOver";

describe("carryOverDate (B5)", () => {
  it("keeps the offset from the week start", () => {
    expect(carryOverDate("2026-12-23", "2026-12-21", "2026-12-28")).toBe("2026-12-30");
    expect(carryOverDate("2026-12-21", "2026-12-21", "2026-12-28")).toBe("2026-12-28");
    expect(carryOverDate("2026-12-27", "2026-12-21", "2026-12-28")).toBe("2027-01-03");
  });

  it("crosses the year boundary", () => {
    expect(carryOverDate("2026-12-30", "2026-12-28", "2027-01-04")).toBe("2027-01-06");
  });

  it("works for a target week that starts on a different weekday", () => {
    // 월요일 시작 주 → 목요일 시작 주: 이틀째는 이틀째로
    expect(carryOverDate("2026-12-22", "2026-12-21", "2027-01-07")).toBe("2027-01-08");
  });
});

describe("defaultCarryTarget (B6)", () => {
  const w = (id: string, startDate: string, createdAt = "2026-01-01T00:00:00Z", yearGoalId = "g") => ({
    id,
    startDate,
    createdAt,
    yearGoalId,
  });
  const source = { id: "s", endDate: "2026-12-27", yearGoalId: "g" };

  it("picks the earliest week of the same goal that starts after the source ends", () => {
    const weeks = [w("s", "2026-12-21"), w("later", "2027-01-04"), w("next", "2026-12-28"), w("before", "2026-12-14")];
    expect(defaultCarryTarget(weeks, source)?.id).toBe("next");
  });

  it("prefers the same goal even when another goal's week is earlier (AC-P1-18)", () => {
    const weeks = [
      w("other", "2026-12-28", undefined, "h"),
      w("same", "2027-01-11"),
      w("other-later", "2027-01-04", undefined, "h"),
    ];
    expect(defaultCarryTarget(weeks, source)?.id).toBe("same");
  });

  it("is undefined when only other goals have later weeks (AC-P1-18)", () => {
    const weeks = [w("s", "2026-12-21"), w("other", "2026-12-28", undefined, "h")];
    expect(defaultCarryTarget(weeks, source)).toBeUndefined();
  });

  it("ignores overlapping or earlier weeks of the same goal and the source itself", () => {
    // 12-24 시작 주는 원래 주와 겹치므로 "다음 주"가 아니다
    const weeks = [w("s", "2026-12-21"), w("overlap", "2026-12-24"), w("before", "2026-12-14")];
    expect(defaultCarryTarget(weeks, source)).toBeUndefined();
  });

  it("breaks ties by creation time", () => {
    const weeks = [w("b", "2026-12-28", "2026-02-01T00:00:00Z"), w("a", "2026-12-28", "2026-01-01T00:00:00Z")];
    expect(defaultCarryTarget(weeks, source)?.id).toBe("a");
  });

  it("is undefined without later weeks", () => {
    expect(defaultCarryTarget([], source)).toBeUndefined();
  });
});

describe("isCarryCandidate (B6)", () => {
  const source = { id: "s", endDate: "2026-12-27" };
  it("accepts only weeks that start after the source ends, regardless of goal", () => {
    expect(isCarryCandidate({ id: "n", startDate: "2026-12-28" }, source)).toBe(true);
    expect(isCarryCandidate({ id: "o", startDate: "2026-12-27" }, source)).toBe(false);
    expect(isCarryCandidate({ id: "s", startDate: "2027-01-01" }, source)).toBe(false);
  });
});
