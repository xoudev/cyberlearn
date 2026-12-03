import { describe, expect, it } from "vitest";
import { masteryTierLabel, skillMasteryMap } from "../portfolio";

describe("masteryTierLabel", () => {
  it("maps percentages to honest French progression tiers", () => {
    expect(masteryTierLabel(0)).toBe("Découverte");
    expect(masteryTierLabel(19)).toBe("Découverte");
    expect(masteryTierLabel(20)).toBe("Bases");
    expect(masteryTierLabel(49)).toBe("Bases");
    expect(masteryTierLabel(50)).toBe("Opérationnel");
    expect(masteryTierLabel(79)).toBe("Opérationnel");
    expect(masteryTierLabel(80)).toBe("Confirmé");
    expect(masteryTierLabel(100)).toBe("Confirmé");
  });
});

describe("skillMasteryMap", () => {
  it("returns all three domains in canonical order with mastery percentages and tiers", () => {
    const map = skillMasteryMap([
      {
        category: "CYBERSEC",
        completedLessons: 16,
        totalLessons: 20,
        completedChallenges: 4,
        totalChallenges: 5,
        completedPaths: ["Sécurité Web"],
      },
      {
        category: "DEV",
        completedLessons: 5,
        totalLessons: 20,
        completedChallenges: 0,
        totalChallenges: 0,
        completedPaths: [],
      },
    ]);

    expect(map.map((m) => m.category)).toEqual(["CYBERSEC", "DEV", "NETWORK"]);
    expect(map[0]?.percent).toBe(80);
    expect(map[0]?.tier).toBe("Confirmé");
    expect(map[0]?.completedPaths).toEqual(["Sécurité Web"]);
    expect(map[1]?.percent).toBe(25);
    expect(map[1]?.tier).toBe("Bases");
    expect(map[2]?.percent).toBe(0);
    expect(map[2]?.tier).toBe("Découverte");
  });
});
