import { describe, expect, it } from "vitest";
import { addDays, diffDays, formatDateKo, isValidDateString, localToday, isWithin, weekdayOf, weekEndDate, yearOf } from "@/lib/domain/dates";

describe("isValidDateString", () => {
  it.each(["2026-12-21", "2024-02-29", "2027-01-01"])("accepts %s", (d) => {
    expect(isValidDateString(d)).toBe(true);
  });

  it.each([
    "2026-02-29", // 평년의 2월 29일
    "2026-13-01",
    "2026-04-31",
    "2026-1-5",
    "2026/12/21",
    "2026-12-21T00:00:00Z",
    "",
  ])("rejects %s", (d) => {
    expect(isValidDateString(d)).toBe(false);
  });
});

describe("addDays", () => {
  it("adds within a month", () => {
    expect(addDays("2026-12-21", 6)).toBe("2026-12-27");
  });

  it("crosses a year boundary", () => {
    expect(addDays("2026-12-28", 6)).toBe("2027-01-03");
  });

  it("handles leap day", () => {
    expect(addDays("2024-02-28", 1)).toBe("2024-02-29");
    expect(addDays("2026-02-28", 1)).toBe("2026-03-01");
  });

  it("supports negative days", () => {
    expect(addDays("2027-01-01", -1)).toBe("2026-12-31");
  });

  it("throws on an invalid date", () => {
    expect(() => addDays("2026-02-30", 1)).toThrow();
  });
});

describe("weekEndDate", () => {
  it("is start + 6 days (7일 기간, PRD 4.4)", () => {
    expect(weekEndDate("2026-12-21")).toBe("2026-12-27");
  });
});

describe("isWithin", () => {
  const start = "2026-12-21";
  const end = "2026-12-27";

  it("includes both ends", () => {
    expect(isWithin(start, start, end)).toBe(true);
    expect(isWithin(end, start, end)).toBe(true);
    expect(isWithin("2026-12-24", start, end)).toBe(true);
  });

  it("excludes days outside", () => {
    expect(isWithin("2026-12-20", start, end)).toBe(false);
    expect(isWithin("2026-12-28", start, end)).toBe(false);
  });
});

describe("yearOf", () => {
  it("returns the year", () => {
    expect(yearOf("2026-12-21")).toBe(2026);
  });
});

describe("weekdayOf", () => {
  it("returns 0 (Sun) – 6 (Sat) without time zone drift", () => {
    expect(weekdayOf("2026-12-21")).toBe(1); // 월
    expect(weekdayOf("2026-12-27")).toBe(0); // 일
    expect(weekdayOf("2027-01-02")).toBe(6); // 토
  });
});

describe("formatDateKo / localToday", () => {
  it("formats Korean date with weekday", () => {
    expect(formatDateKo("2026-12-21")).toBe("12월 21일 (월)");
  });

  it("uses local calendar fields", () => {
    expect(localToday(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05");
  });
});

describe("diffDays", () => {
  it("counts days between dates, across months and years", () => {
    expect(diffDays("2026-12-21", "2026-12-21")).toBe(0);
    expect(diffDays("2026-12-23", "2026-12-21")).toBe(2);
    expect(diffDays("2027-01-03", "2026-12-28")).toBe(6);
    expect(diffDays("2026-12-21", "2026-12-23")).toBe(-2);
    expect(diffDays("2024-03-01", "2024-02-28")).toBe(2); // 윤년
  });

  it("rejects invalid dates", () => {
    expect(() => diffDays("2026-13-01", "2026-12-21")).toThrow(RangeError);
  });
});
