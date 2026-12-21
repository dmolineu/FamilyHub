import { describe, expect, it } from "vitest";
import { choreFormSchema } from "./chores";

describe("choreFormSchema", () => {
  it("requires title and cadence", () => {
    const result = choreFormSchema.safeParse({
      title: "",
      assignedToMemberIds: [],
      cadence: undefined,
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.map((issue) => issue.path.join("."))).toEqual(
        expect.arrayContaining(["title", "cadence"]),
      );
    }
  });

  it("trims title and keeps every selected member", () => {
    const result = choreFormSchema.safeParse({
      title: "  Take out trash  ",
      assignedToMemberIds: ["member-1", "member-2"],
      cadence: "WEEKLY",
      points: "4",
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).toEqual({
        title: "Take out trash",
        assignedToMemberIds: ["member-1", "member-2"],
        cadence: "WEEKLY",
        daysOfWeek: [],
        points: 4,
      });
    }
  });

  it("keeps the chosen days for a weekly chore and defaults to none", () => {
    const weekly = choreFormSchema.safeParse({
      title: "Take out bins",
      cadence: "WEEKLY",
      daysOfWeek: ["MONDAY", "THURSDAY"],
      points: 2,
    });
    expect(weekly.success).toBe(true);
    if (weekly.success) {
      expect(weekly.data.daysOfWeek).toEqual(["MONDAY", "THURSDAY"]);
    }

    const daily = choreFormSchema.safeParse({
      title: "Dishes",
      cadence: "DAILY",
      points: 2,
    });
    expect(daily.success).toBe(true);
    if (daily.success) {
      expect(daily.data.daysOfWeek).toEqual([]);
    }
  });

  it("treats no selected members as a chore for anyone", () => {
    const result = choreFormSchema.safeParse({
      title: "Feed the dog",
      cadence: "DAILY",
      points: 1,
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.assignedToMemberIds).toEqual([]);
    }
  });

  it("requires whole points from 1 to 100, with no default", () => {
    for (const points of [undefined, "", "0", "101", "2.5", "lots"]) {
      const result = choreFormSchema.safeParse({
        title: "Dishes",
        cadence: "DAILY",
        points,
      });
      expect(result.success, String(points)).toBe(false);
      if (!result.success) {
        expect(result.error.issues[0].message).toBe(
          "Give this chore 1 to 100 points",
        );
      }
    }
  });

  it("rejects unsupported cadences", () => {
    const result = choreFormSchema.safeParse({
      title: "Take out trash",
      assignedToMemberIds: ["member-1"],
      cadence: "YEARLY",
    });

    expect(result.success).toBe(false);
  });

  const base = {
    title: "Shower",
    assignedToMemberIds: ["member-1"],
    points: "1",
  };

  it("needs a gap of 1 to 60 days for a chore that repeats after it's done", () => {
    const ok = choreFormSchema.safeParse({
      ...base,
      cadence: "AFTER_DONE",
      repeatEveryDays: "2",
    });
    expect(ok.success && ok.data.repeatEveryDays).toBe(2);
    for (const bad of ["", "0", "61", "1.5"]) {
      expect(
        choreFormSchema.safeParse({
          ...base,
          cadence: "AFTER_DONE",
          repeatEveryDays: bad,
        }).success,
      ).toBe(false);
    }
  });

  it("needs a gap of 1 to 60 for a fixed every-few-days chore", () => {
    const ok = choreFormSchema.safeParse({
      ...base,
      cadence: "EVERY_N_DAYS",
      repeatEveryDays: "2",
    });
    expect(ok.success && ok.data.repeatEveryDays).toBe(2);
    expect(
      choreFormSchema.safeParse({
        ...base,
        cadence: "EVERY_N_DAYS",
        repeatEveryDays: "",
      }).success,
    ).toBe(false);
  });

  it("takes a one-time chore with no gap and no days", () => {
    const result = choreFormSchema.safeParse({
      ...base,
      cadence: "ONCE",
      repeatEveryDays: "3",
      daysOfWeek: ["MONDAY"],
    });
    expect(result.success && result.data.repeatEveryDays).toBeUndefined();
    expect(result.success && result.data.daysOfWeek).toEqual([]);
  });

  it("drops the gap for any other cadence", () => {
    const result = choreFormSchema.safeParse({
      ...base,
      cadence: "DAILY",
      repeatEveryDays: "3",
    });
    expect(result.success && result.data.repeatEveryDays).toBeUndefined();
  });

  it("keeps a time of day and an icon, and leaves them out when empty", () => {
    const set = choreFormSchema.safeParse({
      ...base,
      cadence: "DAILY",
      timeOfDay: "20:00",
      icon: " 👕 ",
    });
    expect(set.success && set.data).toMatchObject({
      timeOfDay: "20:00",
      icon: "👕",
    });
    const empty = choreFormSchema.safeParse({
      ...base,
      cadence: "DAILY",
      timeOfDay: "",
      icon: "",
    });
    expect(empty.success && empty.data.timeOfDay).toBeUndefined();
    expect(empty.success && empty.data.icon).toBeUndefined();
    expect(
      choreFormSchema.safeParse({
        ...base,
        cadence: "DAILY",
        timeOfDay: "25:00",
      }).success,
    ).toBe(false);
    expect(
      choreFormSchema.safeParse({
        ...base,
        cadence: "DAILY",
        icon: "not an icon at all",
      }).success,
    ).toBe(false);
  });
});
